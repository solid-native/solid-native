import assert from "node:assert/strict";
import test from "node:test";

import { createRoot, createSignal } from "solid-js";

import {
  NetworkRequestCancelledError,
  NetworkRequestTimedOutError,
  NetworkTransportError,
} from "../dist/index.js";
import { createServerEventStream } from "../dist/solid-server-events.js";

function controlledRequester() {
  const requests = [];
  return {
    requests,
    requestText(request, observer = {}) {
      let resolve;
      let reject;
      let settled = false;
      let response;
      let chunkCount = 0;
      let receivedCharacters = 0;
      const result = new Promise((resolveResult, rejectResult) => {
        resolve = resolveResult;
        reject = rejectResult;
      });
      const entry = {
        request,
        cancellations: 0,
        open(overrides = {}) {
          if (settled) return;
          response = {
            status: 200,
            url: request.url,
            headers: { "Content-Type": "text/event-stream" },
            ...overrides,
          };
          try {
            observer.onResponse?.(response);
          } catch (error) {
            settled = true;
            reject(error);
          }
        },
        chunk(text) {
          if (settled) return;
          chunkCount += 1;
          receivedCharacters += text.length;
          try {
            observer.onChunk?.({
              sequence: chunkCount,
              text,
              loaded: receivedCharacters,
            });
          } catch (error) {
            settled = true;
            reject(error);
          }
        },
        finish() {
          if (settled) return;
          settled = true;
          resolve({ response, chunkCount, receivedCharacters });
        },
        fail(error) {
          if (settled) return;
          settled = true;
          reject(error);
        },
      };
      requests.push(entry);
      return Object.freeze({
        result,
        cancel() {
          if (settled) return;
          entry.cancellations += 1;
          settled = true;
          reject(new NetworkRequestCancelledError());
        },
      });
    },
  };
}

function controlledScheduler() {
  const tasks = [];
  return {
    tasks,
    schedule(callback, delayMilliseconds) {
      const task = {
        callback,
        delayMilliseconds,
        cancellations: 0,
        active: true,
        fire() {
          if (!task.active) return;
          task.active = false;
          callback();
        },
        forceStaleCallback() {
          callback();
        },
      };
      tasks.push(task);
      return Object.freeze({
        cancel() {
          if (!task.active) return;
          task.active = false;
          task.cancellations += 1;
        },
      });
    },
  };
}

async function turn() {
  await Promise.resolve();
  await Promise.resolve();
}

for (const callback of ["onResponse", "onEvent"]) {
  for (const action of ["cancel", "restart"]) {
    test(`${callback} can ${action} without publishing stale connection state`, async (t) => {
      const requester = controlledRequester();
      let stream;
      let replacement;
      let calls = 0;
      createRoot((dispose) => {
        t.after(dispose);
        stream = createServerEventStream(requester, false, {
          [callback]() {
            if (++calls !== 1) return;
            if (action === "cancel") stream.cancel();
            else
              replacement = stream.restart({
                url: "https://api.example.test/new",
              });
          },
        });
      });
      await turn();
      const original = stream.restart({ url: "https://api.example.test/old" });
      requester.requests[0].open();
      if (callback === "onEvent") {
        requester.requests[0].chunk(
          "id: obsolete\ndata: old\n\ndata: also old\n\n",
        );
      }
      await assert.rejects(original, NetworkRequestCancelledError);
      assert.equal(stream.state, action === "cancel" ? "closed" : "connecting");
      assert.equal(stream.latest, undefined);
      assert.equal(stream.eventCount, 0);
      assert.equal(stream.lastEventId, "");
      assert.equal(calls, 1);
      if (action === "restart") {
        assert.equal(stream.response, undefined);
        requester.requests[1].open();
        requester.requests[1].chunk("data: current\n\n");
        requester.requests[1].finish();
        assert.equal((await replacement).eventCount, 1);
        assert.equal(stream.latest.data, "current");
      }
    });
  }
}

test("onError can restart without rejecting the replacement series", async (t) => {
  const requester = controlledRequester();
  const failure = new Error("original failure");
  let stream;
  let replacement;
  createRoot((dispose) => {
    t.after(dispose);
    stream = createServerEventStream(requester, false, {
      onError() {
        replacement = stream.restart({
          url: "https://api.example.test/replacement",
        });
      },
    });
  });
  await turn();
  const original = stream.restart({ url: "https://api.example.test/original" });
  requester.requests[0].fail(failure);
  await assert.rejects(original, (error) => error === failure);
  requester.requests[1].open();
  requester.requests[1].chunk("data: recovered\n\n");
  requester.requests[1].finish();
  assert.equal((await replacement).eventCount, 1);
  assert.equal(stream.state, "closed");
  assert.equal(stream.latest.data, "recovered");
});

test("cancels a timer returned after its scheduler cancels the stream", async (t) => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  let stream;
  createRoot((dispose) => {
    t.after(dispose);
    stream = createServerEventStream(requester, false, {
      reconnect: {
        maxAttempts: 1,
        scheduler: {
          schedule(callback, delay) {
            stream.cancel();
            return scheduler.schedule(callback, delay);
          },
        },
      },
    });
  });
  await turn();
  const result = stream.restart({
    url: "https://api.example.test/cancel-schedule",
  });
  requester.requests[0].open();
  requester.requests[0].finish();
  await assert.rejects(result, NetworkRequestCancelledError);
  assert.equal(scheduler.tasks[0].cancellations, 1);
  scheduler.tasks[0].forceStaleCallback();
  assert.equal(requester.requests.length, 1);
  assert.equal(stream.state, "closed");
});

test("observes a rejected handle returned after synchronous observer failure", async (t) => {
  const transport = controlledRequester();
  const failure = new Error("synchronous response observer failed");
  const requester = {
    requestText(request, observer) {
      const handle = transport.requestText(request, observer);
      transport.requests.at(-1).open();
      return handle;
    },
  };
  let stream;
  createRoot((dispose) => {
    t.after(dispose);
    stream = createServerEventStream(requester, false, {
      onResponse() {
        throw failure;
      },
    });
  });
  await turn();
  await assert.rejects(
    stream.restart({ url: "https://api.example.test/synchronous" }),
    (error) => error === failure,
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(stream.state, "errored");
  assert.equal(stream.error, failure);
});

test("projects one native SSE connection into fine-grained Solid state", async () => {
  const requester = controlledRequester();
  const delivered = [];
  const responses = [];
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(
      requester,
      { url: "https://api.example.test/assistant" },
      {
        onResponse: (response) => responses.push(response.url),
        onEvent: (event) => delivered.push(event.data),
      },
    );
  });

  await turn();
  assert.equal(stream.state, "connecting");
  assert.equal(stream.active, true);
  requester.requests[0].open();
  await turn();
  assert.equal(stream.state, "open");
  assert.equal(stream.response.status, 200);
  assert.deepEqual(responses, ["https://api.example.test/assistant"]);

  requester.requests[0].chunk(
    "id: answer-1\nevent: token\ndata: first\nretry: 750\n\n",
  );
  await turn();
  assert.equal(stream().type, "token");
  assert.equal(stream.latest.data, "first");
  assert.equal(stream.eventCount, 1);
  assert.equal(stream.connectionEventCount, 1);
  assert.equal(stream.connectionCount, 1);
  assert.equal(stream.reconnectCount, 0);
  assert.equal(stream.lastEventId, "answer-1");
  assert.equal(stream.retryMilliseconds, 750);
  assert.deepEqual(delivered, ["first"]);

  requester.requests[0].chunk("data: final");
  requester.requests[0].finish();
  await turn();
  assert.equal(stream.state, "closed");
  assert.equal(stream.active, false);
  assert.equal(stream().data, "final");
  assert.equal(stream.eventCount, 2);
  assert.equal(stream.connectionEventCount, 2);
  assert.equal(stream.pendingRetryMilliseconds, undefined);
  assert.equal(stream.result.eventCount, 2);
  assert.deepEqual(delivered, ["first", "final"]);
  dispose();
});

test("reconnects bounded clean closes with retry hints and Last-Event-ID", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  const events = [];
  const request = {
    url: "https://api.example.test/resume",
    headers: {
      Authorization: "stable",
      "last-event-id": "seed",
    },
  };
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(requester, false, {
      onEvent: (event) => events.push(event),
      reconnect: {
        maxAttempts: 2,
        defaultRetryMilliseconds: 30,
        minimumRetryMilliseconds: 20,
        maximumRetryMilliseconds: 50,
        scheduler,
      },
    });
  });
  await turn();

  const settled = stream.restart(request);
  request.headers.Authorization = "mutated";
  request.headers.extra = "late";
  await turn();
  assert.equal(stream.lastEventId, "seed");
  assert.equal(stream.connectionCount, 1);
  requester.requests[0].open();
  requester.requests[0].chunk(
    "retry: 75\nid: first\nevent: token\ndata: one\n\n",
  );
  requester.requests[0].finish();
  await turn();

  assert.equal(stream.state, "waiting");
  assert.equal(stream.active, true);
  assert.equal(stream.eventCount, 1);
  assert.equal(stream.connectionEventCount, 1);
  assert.equal(stream.connectionCount, 1);
  assert.equal(stream.reconnectCount, 0);
  assert.equal(stream.lastEventId, "first");
  assert.equal(stream.retryMilliseconds, 75);
  assert.equal(stream.pendingRetryMilliseconds, 50);
  assert.equal(scheduler.tasks.length, 1);
  assert.equal(scheduler.tasks[0].delayMilliseconds, 50);

  scheduler.tasks[0].fire();
  await turn();
  assert.equal(requester.requests.length, 2);
  assert.equal(stream.state, "connecting");
  assert.equal(stream.connectionCount, 2);
  assert.equal(stream.reconnectCount, 1);
  assert.equal(stream.eventCount, 1);
  assert.equal(stream.connectionEventCount, 0);
  assert.deepEqual(requester.requests[1].request.headers, {
    Authorization: "stable",
    "Last-Event-ID": "first",
  });

  requester.requests[1].open();
  requester.requests[1].chunk("data: inherited\n\nid:\ndata: reset\n\n");
  requester.requests[1].finish();
  await turn();
  assert.equal(events[1].lastEventId, "first");
  assert.equal(events[1].retryMilliseconds, 75);
  assert.equal(events[2].lastEventId, "");
  assert.equal(stream.lastEventId, "");
  assert.equal(stream.eventCount, 3);
  assert.equal(stream.connectionEventCount, 2);
  assert.equal(stream.state, "waiting");

  scheduler.tasks[1].fire();
  await turn();
  assert.equal(requester.requests.length, 3);
  assert.deepEqual(requester.requests[2].request.headers, {
    Authorization: "stable",
  });
  requester.requests[2].open();
  requester.requests[2].chunk("id: final\ndata: done\n\n");
  requester.requests[2].finish();
  const result = await settled;

  assert.equal(result.eventCount, 1);
  assert.equal(result.lastEventId, "final");
  assert.equal(stream.state, "closed");
  assert.equal(stream.active, false);
  assert.equal(stream.eventCount, 4);
  assert.equal(stream.connectionEventCount, 1);
  assert.equal(stream.connectionCount, 3);
  assert.equal(stream.reconnectCount, 2);
  assert.equal(stream.pendingRetryMilliseconds, undefined);
  assert.deepEqual(
    events.map((event) => event.data),
    ["one", "inherited", "reset", "done"],
  );
  dispose();
});

test("reconnects transient failures from ID-only progress but not protocol failures", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  const reported = [];
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(
      requester,
      {
        url: "https://api.example.test/transient",
        headers: { "X-Stable": "yes" },
      },
      {
        onError: (error) => reported.push(error),
        reconnect: {
          maxAttempts: 2,
          defaultRetryMilliseconds: 25,
          scheduler,
        },
      },
    );
  });
  await turn();
  requester.requests[0].open();
  requester.requests[0].chunk("retry: 40\nid: parsed-without-data\n\n");
  const firstFailure = new NetworkTransportError("offline");
  requester.requests[0].fail(firstFailure);
  await turn();

  assert.equal(stream.state, "waiting");
  assert.equal(stream.lastEventId, "parsed-without-data");
  assert.equal(stream.retryMilliseconds, 40);
  assert.equal(stream.pendingRetryMilliseconds, 40);
  assert.deepEqual(reported, []);
  scheduler.tasks[0].fire();
  await turn();
  assert.equal(
    requester.requests[1].request.headers["Last-Event-ID"],
    "parsed-without-data",
  );

  const terminal = new Error("application protocol rejected");
  requester.requests[1].fail(terminal);
  await turn();
  assert.equal(stream.state, "errored");
  assert.equal(stream.error, terminal);
  assert.deepEqual(reported, [terminal]);
  assert.equal(scheduler.tasks.length, 1);
  dispose();
});

test("reconnects native timeouts and stops at the explicit attempt bound", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(
      requester,
      { url: "https://api.example.test/timeout" },
      {
        reconnect: {
          maxAttempts: 1,
          defaultRetryMilliseconds: 5,
          scheduler,
        },
      },
    );
  });
  await turn();
  requester.requests[0].fail(new NetworkRequestTimedOutError());
  await turn();
  scheduler.tasks[0].fire();
  await turn();
  const terminal = new NetworkRequestTimedOutError();
  requester.requests[1].fail(terminal);
  await turn();

  assert.equal(stream.state, "errored");
  assert.equal(stream.error, terminal);
  assert.equal(stream.connectionCount, 2);
  assert.equal(stream.reconnectCount, 1);
  assert.equal(scheduler.tasks.length, 1);
  dispose();
});

test("cancels waiting reconnects and suppresses stale timer callbacks", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(requester, false, {
      reconnect: {
        maxAttempts: 1,
        defaultRetryMilliseconds: 10,
        scheduler,
      },
    });
  });
  await turn();
  const settled = stream.restart({
    url: "https://api.example.test/cancel-wait",
  });
  await turn();
  requester.requests[0].open();
  requester.requests[0].finish();
  await turn();
  assert.equal(stream.state, "waiting");

  stream.cancel();
  await assert.rejects(settled, NetworkRequestCancelledError);
  assert.equal(stream.state, "closed");
  assert.equal(stream.active, false);
  assert.equal(scheduler.tasks[0].cancellations, 1);
  scheduler.tasks[0].forceStaleCallback();
  await turn();
  assert.equal(requester.requests.length, 1);
  dispose();
});

test("source replacement and owner disposal cancel reconnect timers", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  let dispose;
  let setRequest;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    const [request, updateRequest] = createSignal({
      url: "https://api.example.test/first-series",
    });
    setRequest = updateRequest;
    createServerEventStream(requester, request, {
      reconnect: {
        maxAttempts: 1,
        defaultRetryMilliseconds: 10,
        scheduler,
      },
    });
  });
  await turn();
  requester.requests[0].open();
  requester.requests[0].finish();
  await turn();
  setRequest({ url: "https://api.example.test/replacement" });
  await turn();
  assert.equal(scheduler.tasks[0].cancellations, 1);
  assert.equal(requester.requests.length, 2);
  scheduler.tasks[0].forceStaleCallback();
  assert.equal(requester.requests.length, 2);

  requester.requests[1].open();
  requester.requests[1].finish();
  await turn();
  dispose();
  assert.equal(scheduler.tasks[1].cancellations, 1);
  scheduler.tasks[1].forceStaleCallback();
  assert.equal(requester.requests.length, 2);
});

test("cancels replaced, restarted, and owner-disposed streams", async () => {
  const requester = controlledRequester();
  let dispose;
  let stream;
  let setRequest;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    const [request, updateRequest] = createSignal({
      url: "https://api.example.test/first",
    });
    setRequest = updateRequest;
    stream = createServerEventStream(requester, request);
  });

  await turn();
  setRequest({ url: "https://api.example.test/second" });
  await turn();
  assert.equal(requester.requests[0].cancellations, 1);
  assert.equal(stream.state, "connecting");
  assert.equal(stream.error, undefined);

  requester.requests[1].open();
  requester.requests[1].chunk("id: 2\ndata: current\n\n");
  await turn();
  assert.equal(stream().data, "current");

  const restarted = stream.restart({
    url: "https://api.example.test/explicit-restart",
  });
  await turn();
  assert.equal(requester.requests[1].cancellations, 1);
  assert.equal(requester.requests.length, 3);
  assert.equal(
    requester.requests[2].request.url,
    "https://api.example.test/explicit-restart",
  );
  assert.throws(() => stream.restart(null), /restart request/u);
  stream.cancel();
  await assert.rejects(restarted, NetworkRequestCancelledError);
  assert.equal(requester.requests[2].cancellations, 1);
  assert.equal(stream.state, "closed");

  setRequest({ url: "https://api.example.test/disposed" });
  await turn();
  dispose();
  assert.equal(requester.requests[3].cancellations, 1);
});

test("reports active failures once and clears state when disabled", async () => {
  const requester = controlledRequester();
  const reported = [];
  let dispose;
  let stream;
  let setRequest;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    const [request, updateRequest] = createSignal({
      url: "https://api.example.test/failure",
    });
    setRequest = updateRequest;
    stream = createServerEventStream(requester, request, {
      onError: (error) => reported.push(error),
    });
  });

  await turn();
  const failure = new Error("offline");
  requester.requests[0].fail(failure);
  await turn();
  assert.equal(stream.state, "errored");
  assert.equal(stream.error, failure);
  assert.deepEqual(reported, [failure]);

  setRequest(false);
  await turn();
  assert.equal(stream.state, "unresolved");
  assert.equal(stream.error, undefined);
  assert.equal(stream(), undefined);
  assert.equal(stream.response, undefined);
  assert.equal(await stream.restart(), undefined);
  dispose();
});

test("rejects invalid construction and asynchronous event observers", async () => {
  const requester = controlledRequester();
  assert.throws(
    () =>
      createServerEventStream(requester, {
        url: "https://api.example.test/events",
      }),
    /active Solid owner/u,
  );

  const reported = [];
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    assert.throws(
      () => createServerEventStream(requester, false, { unknown: true }),
      /unknown field/u,
    );
    for (const reconnect of [
      {},
      { maxAttempts: 0 },
      { maxAttempts: 1_001 },
      {
        maxAttempts: 1,
        minimumRetryMilliseconds: 10,
        maximumRetryMilliseconds: 9,
      },
      {
        maxAttempts: 1,
        defaultRetryMilliseconds: 11,
        maximumRetryMilliseconds: 10,
      },
      { maxAttempts: 1, shouldReconnect: true },
      { maxAttempts: 1, scheduler: {} },
      { maxAttempts: 1, unknown: true },
    ]) {
      assert.throws(
        () => createServerEventStream(requester, false, { reconnect }),
        /reconnect/u,
      );
    }
    stream = createServerEventStream(
      requester,
      { url: "https://api.example.test/async" },
      {
        onError: (error) => reported.push(error),
        async onEvent() {},
      },
    );
  });
  await turn();
  requester.requests[0].open();
  requester.requests[0].chunk("data: invalid\n\n");
  await turn();
  assert.equal(stream.state, "errored");
  assert.match(stream.error.message, /complete synchronously/u);
  assert.deepEqual(reported, [stream.error]);
  dispose();
});

test("rejects asynchronous retry decisions and synchronous schedulers", async () => {
  const asyncRequester = controlledRequester();
  const asyncReported = [];
  let disposeAsync;
  let asyncStream;
  createRoot((disposeRoot) => {
    disposeAsync = disposeRoot;
    asyncStream = createServerEventStream(
      asyncRequester,
      { url: "https://api.example.test/async-decision" },
      {
        onError: (error) => asyncReported.push(error),
        reconnect: {
          maxAttempts: 1,
          async shouldReconnect() {
            return true;
          },
        },
      },
    );
  });
  await turn();
  asyncRequester.requests[0].fail(new Error("candidate"));
  await turn();
  assert.equal(asyncStream.state, "errored");
  assert.match(asyncStream.error.message, /return a boolean synchronously/u);
  assert.deepEqual(asyncReported, [asyncStream.error]);
  disposeAsync();

  const syncRequester = controlledRequester();
  let disposeSync;
  let syncStream;
  createRoot((disposeRoot) => {
    disposeSync = disposeRoot;
    syncStream = createServerEventStream(
      syncRequester,
      { url: "https://api.example.test/sync-scheduler" },
      {
        reconnect: {
          maxAttempts: 1,
          defaultRetryMilliseconds: 0,
          scheduler: {
            schedule(callback) {
              callback();
              return { cancel() {} };
            },
          },
        },
      },
    );
  });
  await turn();
  syncRequester.requests[0].open();
  syncRequester.requests[0].finish();
  await turn();
  assert.equal(syncStream.state, "errored");
  assert.match(
    syncStream.error.message,
    /must not invoke callbacks synchronously/u,
  );
  assert.equal(syncRequester.requests.length, 1);
  disposeSync();
});

test("never retries application observer failures", async () => {
  const requester = controlledRequester();
  const scheduler = controlledScheduler();
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(
      requester,
      { url: "https://api.example.test/observer-failure" },
      {
        onEvent() {
          throw new Error("observer failed");
        },
        reconnect: {
          maxAttempts: 1,
          shouldReconnect: () => true,
          scheduler,
        },
      },
    );
  });
  await turn();
  requester.requests[0].open();
  requester.requests[0].chunk("data: event\n\n");
  await turn();
  assert.equal(stream.state, "errored");
  assert.match(stream.error.message, /observer failed/u);
  assert.equal(scheduler.tasks.length, 0);
  assert.equal(requester.requests[0].cancellations, 1);
  dispose();
});

test("rejects ambiguous Last-Event-ID headers before native work", async () => {
  const requester = controlledRequester();
  const reported = [];
  let dispose;
  let stream;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    stream = createServerEventStream(
      requester,
      {
        url: "https://api.example.test/ambiguous-id",
        headers: {
          "Last-Event-ID": "one",
          "last-event-id": "two",
        },
      },
      { onError: (error) => reported.push(error) },
    );
  });
  await turn();
  assert.equal(requester.requests.length, 0);
  assert.equal(stream.state, "errored");
  assert.match(stream.error.message, /duplicate case-insensitive/u);
  assert.deepEqual(reported, [stream.error]);
  dispose();
});
