import {
  createEffect,
  createSignal,
  getOwner,
  onCleanup,
  type Accessor,
} from "solid-js";

import {
  NetworkRequestCancelledError,
  NetworkRequestTimedOutError,
  NetworkTransportError,
  type NetworkResponse,
  type NetworkTextRequest,
} from "./index.js";
import {
  requestServerEvents,
  SERVER_EVENT_MAX_LAST_EVENT_ID_CHARACTERS,
  SERVER_EVENT_MAX_RETRY_MILLISECONDS,
  type NetworkTextRequester,
  type ServerEvent,
  type ServerEventRequestHandle,
  type ServerEventRequestOptions,
  type ServerEventResult,
} from "./server-events.js";

export const SOLID_SERVER_EVENT_DEFAULT_RETRY_MILLISECONDS = 3_000;
export const SOLID_SERVER_EVENT_MAX_RECONNECT_ATTEMPTS = 1_000;

export type SolidServerEventStreamState =
  "unresolved" | "connecting" | "open" | "waiting" | "closed" | "errored";

export type SolidServerEventStreamSource =
  NetworkTextRequest | false | null | undefined;

export interface SolidServerEventReconnectTimer {
  cancel(): void;
}

export interface SolidServerEventReconnectScheduler {
  schedule(
    callback: () => void,
    delayMilliseconds: number,
  ): SolidServerEventReconnectTimer;
}

export interface SolidServerEventReconnectOptions {
  /** Maximum reconnections after the initial connection. */
  readonly maxAttempts: number;
  readonly defaultRetryMilliseconds?: number;
  readonly minimumRetryMilliseconds?: number;
  readonly maximumRetryMilliseconds?: number;
  /** Defaults to true, matching EventSource's clean-EOF behavior. */
  readonly reconnectOnCleanClose?: boolean;
  /** Defaults to native transport failures and timeouts only. */
  readonly shouldReconnect?: (error: unknown) => boolean;
  /** Injectable only so timer ownership and races can be proven deterministically. */
  readonly scheduler?: SolidServerEventReconnectScheduler;
}

export interface SolidServerEventStreamOptions {
  /** Runs synchronously before the response is published by the stream. */
  readonly onResponse?: (response: NetworkResponse) => unknown;
  /** Runs synchronously before the event is published by the stream accessor. */
  readonly onEvent?: (event: ServerEvent) => unknown;
  /** Reports one terminal stream failure; reconnectable failures remain internal. */
  readonly onError?: (error: unknown) => unknown;
  readonly request?: ServerEventRequestOptions;
  /** Omit to retain one explicitly managed connection. */
  readonly reconnect?: SolidServerEventReconnectOptions;
}

/** A Solid-owned view of one bounded logical SSE stream. */
export interface SolidServerEventStream {
  (): ServerEvent | undefined;
  readonly state: SolidServerEventStreamState;
  readonly active: boolean;
  readonly error: unknown;
  readonly latest: ServerEvent | undefined;
  readonly response: NetworkResponse | undefined;
  readonly result: ServerEventResult | undefined;
  /** Events delivered across the current logical stream, including reconnects. */
  readonly eventCount: number;
  /** Events delivered by the current or most recently completed connection. */
  readonly connectionEventCount: number;
  /** Connections actually started in the current logical stream. */
  readonly connectionCount: number;
  /** Reconnection attempts actually started after the initial connection. */
  readonly reconnectCount: number;
  readonly lastEventId: string;
  readonly retryMilliseconds: number | undefined;
  /** Delay owned by the stream while state is waiting. */
  readonly pendingRetryMilliseconds: number | undefined;
  restart(request?: NetworkTextRequest): Promise<ServerEventResult | undefined>;
  cancel(): void;
}

interface SnapshotReconnectOptions {
  readonly maxAttempts: number;
  readonly defaultRetryMilliseconds: number;
  readonly minimumRetryMilliseconds: number;
  readonly maximumRetryMilliseconds: number;
  readonly reconnectOnCleanClose: boolean;
  readonly shouldReconnect?: (error: unknown) => boolean;
  readonly scheduler: SolidServerEventReconnectScheduler;
}

interface SnapshotStreamOptions {
  readonly onResponse?: (response: NetworkResponse) => unknown;
  readonly onEvent?: (event: ServerEvent) => unknown;
  readonly onError?: (error: unknown) => unknown;
  readonly request?: ServerEventRequestOptions;
  readonly reconnect?: SnapshotReconnectOptions;
}

interface ActiveSeries {
  readonly generation: number;
  readonly promise: Promise<ServerEventResult | undefined>;
  resolve(result: ServerEventResult | undefined): void;
  reject(error: unknown): void;
  settled: boolean;
}

const OPTION_KEYS = new Set([
  "onResponse",
  "onEvent",
  "onError",
  "request",
  "reconnect",
]);
const RECONNECT_OPTION_KEYS = new Set([
  "maxAttempts",
  "defaultRetryMilliseconds",
  "minimumRetryMilliseconds",
  "maximumRetryMilliseconds",
  "reconnectOnCleanClose",
  "shouldReconnect",
  "scheduler",
]);

const DEFAULT_RECONNECT_SCHEDULER: SolidServerEventReconnectScheduler =
  Object.freeze({
    schedule(callback: () => void, delayMilliseconds: number) {
      const timers = globalThis as unknown as Readonly<{
        setTimeout(callback: () => void, delayMilliseconds: number): unknown;
        clearTimeout(timer: unknown): void;
      }>;
      const timer = timers.setTimeout(callback, delayMilliseconds);
      return Object.freeze({
        cancel(): void {
          timers.clearTimeout(timer);
        },
      });
    },
  });

function record(
  value: unknown,
  path: string,
): Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${path} must be a plain object.`);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(`${path} must be a plain object.`);
  }
  return value as Readonly<Record<string, unknown>>;
}

function boundedInteger(
  value: unknown,
  path: string,
  minimum: number,
  maximum: number,
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new TypeError(
      `${path} must be an integer from ${minimum} through ${maximum}.`,
    );
  }
  return value;
}

function snapshotReconnectOptions(value: unknown): SnapshotReconnectOptions {
  const source = record(value, "Solid server-event reconnect options");
  for (const key of Object.keys(source)) {
    if (!RECONNECT_OPTION_KEYS.has(key)) {
      throw new TypeError(
        `Solid server-event reconnect options contain unknown field ${JSON.stringify(key)}.`,
      );
    }
  }
  const maxAttempts = boundedInteger(
    source.maxAttempts,
    "Solid server-event reconnect maxAttempts",
    1,
    SOLID_SERVER_EVENT_MAX_RECONNECT_ATTEMPTS,
  );
  const minimumRetryMilliseconds =
    source.minimumRetryMilliseconds === undefined
      ? 0
      : boundedInteger(
          source.minimumRetryMilliseconds,
          "Solid server-event reconnect minimumRetryMilliseconds",
          0,
          SERVER_EVENT_MAX_RETRY_MILLISECONDS,
        );
  const maximumRetryMilliseconds =
    source.maximumRetryMilliseconds === undefined
      ? SERVER_EVENT_MAX_RETRY_MILLISECONDS
      : boundedInteger(
          source.maximumRetryMilliseconds,
          "Solid server-event reconnect maximumRetryMilliseconds",
          0,
          SERVER_EVENT_MAX_RETRY_MILLISECONDS,
        );
  const defaultRetryMilliseconds =
    source.defaultRetryMilliseconds === undefined
      ? SOLID_SERVER_EVENT_DEFAULT_RETRY_MILLISECONDS
      : boundedInteger(
          source.defaultRetryMilliseconds,
          "Solid server-event reconnect defaultRetryMilliseconds",
          0,
          SERVER_EVENT_MAX_RETRY_MILLISECONDS,
        );
  if (minimumRetryMilliseconds > maximumRetryMilliseconds) {
    throw new TypeError(
      "Solid server-event reconnect minimumRetryMilliseconds cannot exceed maximumRetryMilliseconds.",
    );
  }
  if (
    defaultRetryMilliseconds < minimumRetryMilliseconds ||
    defaultRetryMilliseconds > maximumRetryMilliseconds
  ) {
    throw new TypeError(
      "Solid server-event reconnect defaultRetryMilliseconds must be inside the configured retry range.",
    );
  }
  if (
    source.reconnectOnCleanClose !== undefined &&
    typeof source.reconnectOnCleanClose !== "boolean"
  ) {
    throw new TypeError(
      "Solid server-event reconnect reconnectOnCleanClose must be a boolean.",
    );
  }
  if (
    source.shouldReconnect !== undefined &&
    typeof source.shouldReconnect !== "function"
  ) {
    throw new TypeError(
      "Solid server-event reconnect shouldReconnect must be a function.",
    );
  }
  let scheduler = DEFAULT_RECONNECT_SCHEDULER;
  if (source.scheduler !== undefined) {
    const candidate = record(
      source.scheduler,
      "Solid server-event reconnect scheduler",
    );
    if (typeof candidate.schedule !== "function") {
      throw new TypeError(
        "Solid server-event reconnect scheduler must provide schedule().",
      );
    }
    scheduler = Object.freeze({
      schedule:
        candidate.schedule as SolidServerEventReconnectScheduler["schedule"],
    });
  }
  return Object.freeze({
    maxAttempts,
    defaultRetryMilliseconds,
    minimumRetryMilliseconds,
    maximumRetryMilliseconds,
    reconnectOnCleanClose: source.reconnectOnCleanClose !== false,
    ...(source.shouldReconnect === undefined
      ? {}
      : {
          shouldReconnect: source.shouldReconnect as (
            error: unknown,
          ) => boolean,
        }),
    scheduler,
  });
}

function snapshotOptions(
  value: SolidServerEventStreamOptions,
): SnapshotStreamOptions {
  const source = record(value, "Solid server-event stream options");
  for (const key of Object.keys(source)) {
    if (!OPTION_KEYS.has(key)) {
      throw new TypeError(
        `Solid server-event stream options contain unknown field ${JSON.stringify(key)}.`,
      );
    }
  }
  if (source.onEvent !== undefined && typeof source.onEvent !== "function") {
    throw new TypeError(
      "Solid server-event stream onEvent must be a function.",
    );
  }
  if (
    source.onResponse !== undefined &&
    typeof source.onResponse !== "function"
  ) {
    throw new TypeError(
      "Solid server-event stream onResponse must be a function.",
    );
  }
  if (source.onError !== undefined && typeof source.onError !== "function") {
    throw new TypeError(
      "Solid server-event stream onError must be a function.",
    );
  }
  const requestOptions =
    source.request === undefined
      ? undefined
      : Object.freeze({
          ...record(
            source.request,
            "Solid server-event stream request options",
          ),
        });
  return Object.freeze({
    ...(source.onResponse === undefined
      ? {}
      : {
          onResponse: source.onResponse as (
            response: NetworkResponse,
          ) => unknown,
        }),
    ...(source.onEvent === undefined
      ? {}
      : { onEvent: source.onEvent as (event: ServerEvent) => unknown }),
    ...(source.onError === undefined
      ? {}
      : { onError: source.onError as (error: unknown) => unknown }),
    ...(requestOptions === undefined
      ? {}
      : { request: requestOptions as ServerEventRequestOptions }),
    ...(source.reconnect === undefined
      ? {}
      : { reconnect: snapshotReconnectOptions(source.reconnect) }),
  });
}

function validateRequester(value: NetworkTextRequester): void {
  const requester = record(value, "Solid server-event network requester");
  if (typeof requester.requestText !== "function") {
    throw new TypeError(
      "Solid server-event network requester must provide requestText().",
    );
  }
}

function isThenable(value: unknown): boolean {
  return (
    value !== null &&
    value !== undefined &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as Readonly<{ then?: unknown }>).then === "function"
  );
}

function deliver<T>(
  callback: ((value: T) => unknown) | undefined,
  value: T,
  name: "onResponse" | "onEvent",
): void {
  if (callback === undefined) return;
  const result = callback(value);
  if (isThenable(result)) {
    void Promise.resolve(result).catch(() => undefined);
    throw new TypeError(
      `Solid server-event stream ${name} must complete synchronously.`,
    );
  }
}

function reportError(error: unknown, options: SnapshotStreamOptions): void {
  try {
    const reported = options.onError?.(error);
    void Promise.resolve(reported).catch(() => undefined);
  } catch {
    // Diagnostics cannot break stream settlement or owner cleanup.
  }
}

function snapshotRequest(
  value: NetworkTextRequest,
  path: string,
): NetworkTextRequest {
  const source = record(value, path);
  const copy: Record<string, unknown> = { ...source };
  if (source.headers === null || source.headers === undefined) {
    delete copy.headers;
  } else {
    copy.headers = Object.freeze({
      ...record(source.headers, `${path} headers`),
    });
  }
  return Object.freeze(copy) as unknown as NetworkTextRequest;
}

function initialLastEventIdFromRequest(
  request: NetworkTextRequest,
): string | undefined {
  let result: string | undefined;
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    if (name.toLowerCase() !== "last-event-id") continue;
    if (result !== undefined) {
      throw new TypeError(
        "Solid server-event stream request contains duplicate case-insensitive Last-Event-ID headers.",
      );
    }
    result = value;
  }
  return result;
}

function validateLastEventId(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length > SERVER_EVENT_MAX_LAST_EVENT_ID_CHARACTERS ||
    /[\u0000\r\n]/u.test(value)
  ) {
    throw new TypeError(
      `Solid server-event initial last event ID must be a string of at most ${SERVER_EVENT_MAX_LAST_EVENT_ID_CHARACTERS} characters without null bytes or line breaks.`,
    );
  }
  return value;
}

function requestWithLastEventId(
  request: NetworkTextRequest,
  lastEventId: string,
): NetworkTextRequest {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    if (name.toLowerCase() !== "last-event-id") headers[name] = value;
  }
  if (lastEventId !== "") headers["Last-Event-ID"] = lastEventId;
  return Object.freeze({
    ...request,
    headers: Object.freeze(headers),
  });
}

function requestOptionsWithResumeState(
  options: ServerEventRequestOptions | undefined,
  lastEventId: string,
  retryMilliseconds: number | undefined,
): ServerEventRequestOptions {
  const { initialRetryMilliseconds: _, ...base } = options ?? {};
  return Object.freeze({
    ...base,
    initialLastEventId: lastEventId,
    ...(retryMilliseconds === undefined
      ? {}
      : { initialRetryMilliseconds: retryMilliseconds }),
  });
}

function defaultShouldReconnect(error: unknown): boolean {
  return (
    error instanceof NetworkTransportError ||
    error instanceof NetworkRequestTimedOutError
  );
}

function retryDecision(
  reconnect: SnapshotReconnectOptions,
  error: unknown,
): boolean {
  const decision =
    reconnect.shouldReconnect === undefined
      ? defaultShouldReconnect(error)
      : reconnect.shouldReconnect(error);
  if (isThenable(decision) || typeof decision !== "boolean") {
    if (isThenable(decision)) {
      void Promise.resolve(decision).catch(() => undefined);
    }
    throw new TypeError(
      "Solid server-event reconnect shouldReconnect must return a boolean synchronously.",
    );
  }
  return decision;
}

function reconnectDelay(
  reconnect: SnapshotReconnectOptions,
  retryMilliseconds: number | undefined,
): number {
  const candidate = retryMilliseconds ?? reconnect.defaultRetryMilliseconds;
  return Math.max(
    reconnect.minimumRetryMilliseconds,
    Math.min(candidate, reconnect.maximumRetryMilliseconds),
  );
}

/**
 * Projects a static or reactive SSE request into one fine-grained Solid stream.
 * Replacement, cancellation, and disposal own every native request and optional
 * reconnect timer. Reconnection is disabled unless a bounded policy is supplied.
 */
export function createServerEventStream(
  requester: NetworkTextRequester,
  source: SolidServerEventStreamSource | Accessor<SolidServerEventStreamSource>,
  rawOptions: SolidServerEventStreamOptions = {},
): SolidServerEventStream {
  validateRequester(requester);
  if (getOwner() === null) {
    throw new Error("createServerEventStream requires an active Solid owner.");
  }
  if (
    typeof source !== "function" &&
    source !== false &&
    source !== null &&
    source !== undefined
  ) {
    record(source, "Solid server-event stream source");
  }
  const options = snapshotOptions(rawOptions);
  const [state, setState] =
    createSignal<SolidServerEventStreamState>("unresolved");
  const [error, setError] = createSignal<unknown>();
  const [event, setEvent] = createSignal<ServerEvent>();
  const [response, setResponse] = createSignal<NetworkResponse>();
  const [result, setResult] = createSignal<ServerEventResult>();
  const [eventCount, setEventCount] = createSignal(0);
  const [connectionEventCount, setConnectionEventCount] = createSignal(0);
  const [connectionCount, setConnectionCount] = createSignal(0);
  const [reconnectCount, setReconnectCount] = createSignal(0);
  const [lastEventId, setLastEventId] = createSignal("");
  const [retryMilliseconds, setRetryMilliseconds] = createSignal<number>();
  const [pendingRetryMilliseconds, setPendingRetryMilliseconds] =
    createSignal<number>();
  let active = true;
  let generation = 0;
  let connectionToken = 0;
  let currentHandle: ServerEventRequestHandle | undefined;
  let currentTimer: SolidServerEventReconnectTimer | undefined;
  let currentSeries: ActiveSeries | undefined;
  let latestRequest: NetworkTextRequest | undefined;
  let resumeLastEventId = "";
  let resumeRetryMilliseconds: number | undefined;

  const isCurrent = (
    requestGeneration: number,
    requestConnectionToken?: number,
  ): boolean =>
    active &&
    requestGeneration === generation &&
    currentSeries?.generation === requestGeneration &&
    (requestConnectionToken === undefined ||
      requestConnectionToken === connectionToken);

  const cancelCurrentHandle = (): void => {
    const handle = currentHandle;
    currentHandle = undefined;
    if (handle === undefined) return;
    try {
      handle.cancel();
    } catch {
      // Generation and connection tokens still suppress stale native work.
    }
  };

  const cancelCurrentTimer = (): void => {
    const timer = currentTimer;
    currentTimer = undefined;
    if (timer === undefined) return;
    try {
      timer.cancel();
    } catch {
      // Generation and connection tokens still suppress stale timer work.
    }
  };

  const rejectCurrentSeries = (failure: unknown): void => {
    const series = currentSeries;
    currentSeries = undefined;
    if (series === undefined || series.settled) return;
    series.settled = true;
    series.reject(failure);
  };

  const resolveCurrentSeries = (
    nextResult: ServerEventResult | undefined,
  ): void => {
    const series = currentSeries;
    currentSeries = undefined;
    if (series === undefined || series.settled) return;
    series.settled = true;
    series.resolve(nextResult);
  };

  const cancelOwnedWork = (failure: unknown): void => {
    cancelCurrentTimer();
    cancelCurrentHandle();
    rejectCurrentSeries(failure);
  };

  const publishFailure = (
    failure: unknown,
    requestGeneration: number,
  ): void => {
    if (!isCurrent(requestGeneration)) return;
    cancelCurrentTimer();
    cancelCurrentHandle();
    setPendingRetryMilliseconds(undefined);
    setError(() => failure);
    setState("errored");
    // Settle this series before application code can start a replacement.
    rejectCurrentSeries(failure);
    reportError(failure, options);
  };

  const resetSeriesState = (): void => {
    setError(undefined);
    setEvent(undefined);
    setResponse(undefined);
    setResult(undefined);
    setEventCount(0);
    setConnectionEventCount(0);
    setConnectionCount(0);
    setReconnectCount(0);
    setLastEventId("");
    setRetryMilliseconds(undefined);
    setPendingRetryMilliseconds(undefined);
    resumeLastEventId = "";
    resumeRetryMilliseconds = undefined;
  };

  const absorbDecoderState = (handle: ServerEventRequestHandle): void => {
    resumeLastEventId = handle.lastEventId;
    resumeRetryMilliseconds = handle.retryMilliseconds;
    setLastEventId(resumeLastEventId);
    setRetryMilliseconds(resumeRetryMilliseconds);
    setConnectionEventCount(handle.eventCount);
  };

  let beginConnection: (
    request: NetworkTextRequest,
    requestGeneration: number,
    attempt: number,
  ) => void;

  const scheduleReconnect = (
    request: NetworkTextRequest,
    requestGeneration: number,
    nextAttempt: number,
  ): void => {
    const reconnect = options.reconnect;
    if (reconnect === undefined || !isCurrent(requestGeneration)) return;
    const delayMilliseconds = reconnectDelay(
      reconnect,
      resumeRetryMilliseconds,
    );
    setError(undefined);
    setPendingRetryMilliseconds(delayMilliseconds);
    setState("waiting");

    let accepted = false;
    let scheduleReturned = false;
    let firedSynchronously = false;
    let timer: SolidServerEventReconnectTimer | undefined;
    let scheduleFailed = false;
    let scheduleFailure: unknown;
    const fire = (): void => {
      if (!scheduleReturned) {
        firedSynchronously = true;
        return;
      }
      if (
        !accepted ||
        !isCurrent(requestGeneration) ||
        currentTimer !== timer
      ) {
        return;
      }
      currentTimer = undefined;
      beginConnection(request, requestGeneration, nextAttempt);
    };
    try {
      timer = reconnect.scheduler.schedule(fire, delayMilliseconds);
    } catch (failure) {
      scheduleFailed = true;
      scheduleFailure = failure;
    }
    scheduleReturned = true;
    if (firedSynchronously) {
      try {
        timer?.cancel();
      } catch {
        // The synchronous scheduler contract error is authoritative.
      }
      publishFailure(
        new TypeError(
          "Solid server-event reconnect scheduler must not invoke callbacks synchronously.",
        ),
        requestGeneration,
      );
      return;
    }
    if (scheduleFailed) {
      publishFailure(scheduleFailure, requestGeneration);
      return;
    }
    if (
      timer === undefined ||
      timer === null ||
      typeof timer !== "object" ||
      typeof timer.cancel !== "function"
    ) {
      publishFailure(
        new TypeError(
          "Solid server-event reconnect scheduler returned an invalid timer handle.",
        ),
        requestGeneration,
      );
      return;
    }
    if (!isCurrent(requestGeneration)) {
      try {
        timer.cancel();
      } catch {
        // A cancelled/replaced owner cannot accept the returned timer.
      }
      return;
    }
    accepted = true;
    currentTimer = timer;
  };

  beginConnection = (
    request: NetworkTextRequest,
    requestGeneration: number,
    attempt: number,
  ): void => {
    if (!isCurrent(requestGeneration)) return;
    const requestConnectionToken = ++connectionToken;
    setError(undefined);
    setResponse(undefined);
    setConnectionEventCount(0);
    setConnectionCount(attempt + 1);
    setReconnectCount(attempt);
    setPendingRetryMilliseconds(undefined);
    setState("connecting");
    const connectionRequest =
      attempt === 0
        ? request
        : requestWithLastEventId(request, resumeLastEventId);
    let observerFailure = false;
    const failObserver = (failure: unknown): void => {
      if (observerFailure) return;
      observerFailure = true;
      publishFailure(failure, requestGeneration);
    };

    let handle: ServerEventRequestHandle;
    try {
      handle = requestServerEvents(
        requester,
        connectionRequest,
        {
          onResponse(nextResponse) {
            if (!isCurrent(requestGeneration, requestConnectionToken)) return;
            try {
              deliver(options.onResponse, nextResponse, "onResponse");
              if (!isCurrent(requestGeneration, requestConnectionToken)) return;
              setResponse(nextResponse);
              setError(undefined);
              setState("open");
            } catch (failure) {
              failObserver(failure);
              throw failure;
            }
          },
          onEvent(nextEvent) {
            if (!isCurrent(requestGeneration, requestConnectionToken)) return;
            try {
              deliver(options.onEvent, nextEvent, "onEvent");
              if (!isCurrent(requestGeneration, requestConnectionToken)) return;
              setEvent(nextEvent);
              setEventCount((count) => count + 1);
              setConnectionEventCount(nextEvent.sequence);
              resumeLastEventId = nextEvent.lastEventId;
              resumeRetryMilliseconds = nextEvent.retryMilliseconds;
              setLastEventId(resumeLastEventId);
              setRetryMilliseconds(resumeRetryMilliseconds);
            } catch (failure) {
              failObserver(failure);
              throw failure;
            }
          },
          onResult(nextResult) {
            if (!isCurrent(requestGeneration, requestConnectionToken)) return;
            setResult(nextResult);
            setConnectionEventCount(nextResult.eventCount);
            resumeLastEventId = nextResult.lastEventId;
            resumeRetryMilliseconds = nextResult.retryMilliseconds;
            setLastEventId(resumeLastEventId);
            setRetryMilliseconds(resumeRetryMilliseconds);
          },
        },
        requestOptionsWithResumeState(
          options.request,
          resumeLastEventId,
          resumeRetryMilliseconds,
        ),
      );
    } catch (failure) {
      if (!observerFailure) publishFailure(failure, requestGeneration);
      return;
    }
    if (!isCurrent(requestGeneration, requestConnectionToken)) {
      // Synchronous observers may end the series before its handle exists.
      // Cancellation still leaves a promise rejection that we must observe.
      void handle.result.catch(() => undefined);
      try {
        handle.cancel();
      } catch {
        // The terminal observer failure is already authoritative.
      }
      return;
    }
    currentHandle = handle;
    void Promise.resolve(handle.result).then(
      (nextResult) => {
        if (!isCurrent(requestGeneration, requestConnectionToken)) return;
        currentHandle = undefined;
        absorbDecoderState(handle);
        const reconnect = options.reconnect;
        if (
          reconnect !== undefined &&
          reconnect.reconnectOnCleanClose &&
          attempt < reconnect.maxAttempts
        ) {
          scheduleReconnect(request, requestGeneration, attempt + 1);
          return;
        }
        setPendingRetryMilliseconds(undefined);
        setError(undefined);
        setState("closed");
        resolveCurrentSeries(nextResult);
      },
      (failure: unknown) => {
        if (!isCurrent(requestGeneration, requestConnectionToken)) return;
        currentHandle = undefined;
        absorbDecoderState(handle);
        if (observerFailure) return;
        const reconnect = options.reconnect;
        if (reconnect !== undefined && attempt < reconnect.maxAttempts) {
          let shouldReconnect: boolean;
          try {
            shouldReconnect = retryDecision(reconnect, failure);
          } catch (decisionFailure) {
            publishFailure(decisionFailure, requestGeneration);
            return;
          }
          if (shouldReconnect) {
            scheduleReconnect(request, requestGeneration, attempt + 1);
            return;
          }
        }
        publishFailure(failure, requestGeneration);
      },
    );
  };

  const start = (
    request: SolidServerEventStreamSource,
  ): Promise<ServerEventResult | undefined> => {
    const requestGeneration = ++generation;
    cancelOwnedWork(new NetworkRequestCancelledError());
    resetSeriesState();
    if (
      !active ||
      request === false ||
      request === null ||
      request === undefined
    ) {
      latestRequest = undefined;
      if (active) setState("unresolved");
      return Promise.resolve(undefined);
    }

    let resolveSeries!: (result: ServerEventResult | undefined) => void;
    let rejectSeries!: (error: unknown) => void;
    const promise = new Promise<ServerEventResult | undefined>(
      (resolve, reject) => {
        resolveSeries = resolve;
        rejectSeries = reject;
      },
    );
    void promise.catch(() => undefined);
    currentSeries = {
      generation: requestGeneration,
      promise,
      resolve: resolveSeries,
      reject: rejectSeries,
      settled: false,
    };

    let stableRequest: NetworkTextRequest;
    try {
      stableRequest = snapshotRequest(
        request,
        "Solid server-event stream request",
      );
      const requestLastEventId = initialLastEventIdFromRequest(stableRequest);
      const configuredLastEventId = options.request?.initialLastEventId;
      resumeLastEventId = validateLastEventId(
        requestLastEventId ?? configuredLastEventId ?? "",
      );
      const configuredRetry = options.request?.initialRetryMilliseconds;
      resumeRetryMilliseconds =
        configuredRetry === undefined
          ? undefined
          : boundedInteger(
              configuredRetry,
              "Solid server-event initialRetryMilliseconds",
              0,
              SERVER_EVENT_MAX_RETRY_MILLISECONDS,
            );
    } catch (failure) {
      latestRequest = undefined;
      publishFailure(failure, requestGeneration);
      return promise;
    }
    latestRequest = stableRequest;
    setLastEventId(resumeLastEventId);
    setRetryMilliseconds(resumeRetryMilliseconds);
    beginConnection(stableRequest, requestGeneration, 0);
    return promise;
  };

  createEffect(
    () => (typeof source === "function" ? source() : source),
    (request) => {
      void start(request).catch(() => undefined);
    },
  );

  onCleanup(() => {
    if (!active) return;
    active = false;
    generation += 1;
    cancelOwnedWork(new NetworkRequestCancelledError());
  });

  const read = (() => event()) as SolidServerEventStream;
  Object.defineProperties(read, {
    state: { enumerable: true, get: state },
    active: {
      enumerable: true,
      get: () =>
        state() === "connecting" || state() === "open" || state() === "waiting",
    },
    error: { enumerable: true, get: error },
    latest: { enumerable: true, get: event },
    response: { enumerable: true, get: response },
    result: { enumerable: true, get: result },
    eventCount: { enumerable: true, get: eventCount },
    connectionEventCount: { enumerable: true, get: connectionEventCount },
    connectionCount: { enumerable: true, get: connectionCount },
    reconnectCount: { enumerable: true, get: reconnectCount },
    lastEventId: { enumerable: true, get: lastEventId },
    retryMilliseconds: { enumerable: true, get: retryMilliseconds },
    pendingRetryMilliseconds: {
      enumerable: true,
      get: pendingRetryMilliseconds,
    },
    restart: {
      enumerable: true,
      value: (
        request?: NetworkTextRequest,
      ): Promise<ServerEventResult | undefined> => {
        if (!active) return Promise.resolve(undefined);
        if (request !== undefined) {
          record(request, "Solid server-event stream restart request");
        }
        return start(request === undefined ? latestRequest : request);
      },
    },
    cancel: {
      enumerable: true,
      value: (): void => {
        if (!active) return;
        generation += 1;
        cancelOwnedWork(new NetworkRequestCancelledError());
        setError(undefined);
        setPendingRetryMilliseconds(undefined);
        setState(latestRequest === undefined ? "unresolved" : "closed");
      },
    },
  });
  return Object.freeze(read);
}
