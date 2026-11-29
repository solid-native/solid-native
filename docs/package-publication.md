# Package publication

Solid Native publishes its public packages under the `@solidnative-dev/*` scope
from `solid-native/solid-native` using tokenless npm Trusted Publishing (OIDC)
with Sigstore provenance.

## Inspect and check the release plan

Run the read-only release plan from the repository root:

```sh
pnpm packages:release-plan
```

The report discovers distributable manifests under `packages/`, validates
internal `workspace:*` references, rejects missing internal packages and
runtime dependency cycles, and emits deterministic dependency waves. A package
appears only after its internal runtime dependencies. Peer dependencies are
validated but do not impose publication order.

For tooling, suppress pnpm's command banner and request the versioned JSON
schema:

```sh
pnpm --silent packages:release-plan --json > package-release-plan.json
```

Release checks can turn the report into a fail-closed gate:

```sh
pnpm packages:release-plan --check
```

`--check` exits nonzero whenever any metadata or structural blocker remains.

## Verify what consumers receive

The release plan does not replace artifact verification:

```sh
pnpm build
pnpm packages:verify
```

`packages:verify` packs every distributable package, checks export and native
artifact allowlists, installs all tarballs into an isolated consumer, imports
the public entrypoints, type-checks them, runs Solid Native TSX through the
installed CLI, and validates that no `workspace:` range leaks into a tarball.

## Configure npm Trusted Publishing (OIDC)

`.github/workflows/publish-packages.yml` publishes all 5 dependency waves using
GitHub Actions OIDC (`id-token: write`) inside the `npm` GitHub Environment,
without any long-lived `NPM_TOKEN` secret.

Each `@solidnative-dev/*` package must already exist on npm and have a Trusted
Publisher relationship matching:

- **Provider:** GitHub Actions
- **Repository:** `solid-native/solid-native`
- **Workflow filename:** `publish-packages.yml`
- **Environment:** `npm`
- **Permission:** publish (`--allow-publish`)

To configure or verify all workspace packages in bulk (automatically using
`npm@11` `>= 11.15.0` if your local `npm` is older):

```sh
# 1. Authenticate with an interactive web login (2FA required; bypass-2FA GATs are not supported)
npm login

# 2. Preview flags without contacting npm
pnpm packages:trust --dry-run

# 3. Configure Trusted Publishing for every package in the release plan
pnpm packages:trust

# 4. Verify all packages match the expected Trusted Publisher config
pnpm packages:trust --check
```

On the first package during `pnpm packages:trust`, npm prompts for 2FA in the
browser. Enabling **"Skip 2FA for the next 5 minutes"** lets the remaining
packages complete automatically with a 2-second rate-limit pause between calls.
The command skips packages that already match, so it is safe to re-run after
adding new packages or recovering from an expired 2FA window. Pass `--replace`
if an existing trust configuration must be revoked and recreated.

The `npm` GitHub Environment on `solid-native/solid-native` is restricted to the
`main` branch and `v*` tags. You can also add required reviewers in GitHub under
**Settings → Environments → `npm`**.

## Trigger a release

Once all packages have Trusted Publishing configured and versions are bumped:

- Push a version tag matching `v*` (dist-tag is inferred from `-alpha.*`,
  `-beta.*`, `-rc.*`, or defaults to `latest`), or
- Trigger **Publish packages** manually via `workflow_dispatch` with an
  explicit `tag` and optional `dry_run: true`.

The workflow runs `pnpm run ci:verify` before executing
`node scripts/publish-packages.mjs --tag <tag> --provenance`, which packs each
package with `pnpm pack` (rewriting `workspace:*` references) and publishes
wave-by-wave via `npm@11`, skipping any `name@version` already on npm.
