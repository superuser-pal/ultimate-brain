# 0147 — How the tests build, isolate and run their fixtures

**Status:** Accepted
**Date:** 2026-12-11
**Release:** 0.20.0
**Keeps:** [0126](0126-code-carries-no-comments.md); [0097](0097-easy-setup-on-windows-and-mac-and-markitdown-required.md) §4 (the maintainers' tooling is not tested on Windows); [0127](0127-git-the-file-system-and-platforms.md), whose rules are the CLI's and not the tests'

## Context

How the test helpers in tests/ build their fixtures fast, keep every test away from the machine's own Git and home folder, and run offline. These reasons lived only in comments in tests/. Decision 0126 removes the comments (CC-466), and no spec section or decision held them, so they are recorded here. Each is a reason the code alone does not show: a change that drops one should read it first.

## Decision

### Git maintenance is off in every test process
- disableGitAutoMaintenance in `tests/git-env.ts` adds `maintenance.auto=false` and `gc.auto=0` through `GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_n`/`GIT_CONFIG_VALUE_n`, after any entries already set, so those keep their meaning. Since Git 2.5x every commit starts a detached `git maintenance run --auto`, which can still be writing into `.git/objects` while a test removes its temp repo, and the removal then fails with ENOTEMPTY (CC-158, CC-230). Every git a test starts, directly, through a script or through the in-process CLI, inherits the environment.
- `tests/helpers.ts` and `tests/scripts-helpers.mjs` call it once when they load, so every test file that imports either runs with it. `tests/git-env.ts` imports nothing, so the scripts' tests can load it.
- Temp folders are removed with `maxRetries: 10, retryDelay: 50` (`REMOVE` in `tests/helpers.ts`, `tests/fixture-templates.ts`, `tests/upgrade-0-12-fixture.ts`), so a busy or still-filling folder is retried instead of failing the test.

### Built once per process, copied per test
- prepareFixture, initCopy and testPackageRoot in `tests/helpers.ts`, and committedFixture and the other templates in `tests/fixture-templates.ts`, build a setup once per test process and copy the finished folder to each test (CC-333): a copy costs a fraction of building again, file by file and Git process by Git process. Each copy holds the same bytes and the same Git history as the setup it replaces, and nothing in a template depends on the folder it was built in.
- The fixture brain holds the shipped skill folders, the brain template's AGENTS.md and agents, and the structure block as `brain index` writes it. `tests/fixtures/brain-acme` itself stays product-neutral: the skill folders are added at runtime.
- What `brain init --no-git` writes is built once per owner and date and copied (initCopy). A test of init itself (its output, `--set-default`, the home folder, Git) runs the real command.
- Copies use `cpSync`, several times faster than `fs.promises.cp` for a tree of small files. A committed template is repacked into one pack (`git repack -a -d`, `git prune-packed`), so there are fewer files to copy per test.
- A template folder is removed when the process exits; a copy after its test.

### The machine's Git and home are never read
- A test that runs Git or the CLI gives it only the brain's own Git configuration (an empty global file, no system file, no identity in the environment), and a temp folder as `HOME`, so a test never reads the machine's identity, global skills or brain (`tests/setup.test.ts`, `tests/init.test.ts`, `tests/branch.test.ts`, `tests/upgrade-0-12-fixture.ts`).
- CI runners have no global Git identity: a test that commits sets a synthetic identity in the repository itself (`tests/skills-fixtures.ts` initBrain, `tests/fixture-templates.ts`, `tests/upgrade-0-12-fixture.ts`, the starter cases of `tests/repo-kit.test.ts`), because init with Git would stop with GIT_IDENTITY_MISSING.
- Every run of the published 0.12.0 CLI passes `--brain` and a temp `HOME`, so no command can reach a real brain or the user's global skills.

### Offline
- `tests/upgrade-0-12-fixture.ts` fetches the published ultimate-brain 0.12.0 tarball once into a cache under the system temp folder (never the repo) and checks it against npm's `dist.integrity` byte for byte; the package's dependencies come from this repo's own `node_modules`. When the tarball can't be fetched and no verified copy is cached, the test is skipped (`context.skip`); a tarball that doesn't match its integrity fails the test.
- The skills-integration and vendoring checks never reach the real GitHub API from a test: `tests/scripts-helpers.mjs` points them at a closed port (`offline`) unless a test starts the mock of `tests/fixtures/github-mock.mjs`.

### Platforms
- A child process that must run in a given time zone gets it through `TZ`, which Node reads at start on macOS, Linux and Windows alike, and reports the zone it ran in, so the test fails rather than passes quietly where `TZ` did not take (`tests/reference-brain-reset.test.mjs`).
- A module loaded with `import()` is given a file URL, as Windows needs (`pathToFileURL`); a path from `readdir` is normalised to forward slashes before it is compared, because Windows gives backslashes.
- The maintainers' release and PR scripts are tested on macOS and in Ubuntu CI only: `tests/scripts-helpers.mjs` exports a `test` that skips on Windows (0097 §4).

### Running and regenerating
- `tests/scripts-*.test.mjs` is one file per script group, so `node --test` runs the groups in parallel.
- `UPDATE_GOLDEN=1` rewrites the golden files of `tests/apply.test.ts` (`tests/fixtures/apply-golden/`).
- Running `tests/skills-fixtures.ts` on its own regenerates the committed `snapshot.json` of fixture snapshots A and B.

## Consequences

- A new test helper that runs Git loads `tests/git-env.ts` (directly or through `tests/helpers.ts`) and removes its temp folders with the retrying options.
- A new fixture that is slow to build is built once per process and copied, never per test, unless the test is about building it.
- No test depends on the machine's Git identity, home folder, time zone or network.

## Evidence
- `tests/git-env.ts`, `tests/helpers.ts`, `tests/fixture-templates.ts`, `tests/scripts-helpers.mjs`, `tests/upgrade-0-12-fixture.ts`, `tests/skills-fixtures.ts`, `tests/reference-brain-reset.test.mjs`.
- CC-158, CC-230 and CC-333 in `build/HISTORY.md`; CC-466's PR, which removed the comments these rules came from.
