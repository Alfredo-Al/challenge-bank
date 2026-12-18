# Engineering judgement (applies to every change)

Goal: meet the technical test with code a senior reviewer would approve. Over-engineering is as
bad a signal as sloppiness: the reviewer reads both as inexperience.

## Keep it simple (YAGNI / KISS)
- Solve the requirement in front of you. No speculative abstractions, generic frameworks,
  plugin systems, factories or base classes "for the future".
- An interface/port is justified only by a real second implementation or a test seam for an
  external system (payment gateway, DB). Not for Clock, IdGenerator, Logger, etc. unless a test
  genuinely needs to control it.
- Prefer the framework's idiomatic way (Nest modules/providers/pipes, RTK `createSlice` /
  `createAsyncThunk` or RTK Query) over hand-rolled equivalents.
- No new dependency when a few lines of code or the platform already cover it. Ask before adding
  one that is not obvious.
- Three similar lines beat a premature abstraction; extract on the third real repetition.
- Delete dead code, unused exports, commented-out code and stale TODOs instead of leaving them.

## Avoid junior mistakes
- No duplication of logic or data: one source of truth for fees, totals, statuses, validation
  rules and types (shared DTO/type, not copy-pasted literals). No magic numbers/strings.
- Data access: no N+1 queries (use joins/`relations`/`IN` queries), select only needed columns,
  index the columns you filter/join on (`reference`, foreign keys), wrap multi-step writes in a
  DB transaction, use conditional updates for concurrency instead of read-then-write.
- No queries or HTTP calls inside loops when a batch call exists; no unbounded polling or retries
  (always timeout + max attempts + backoff).
- Errors: never swallow (`catch {}`), never `console.log` in committed code, no stack traces to
  clients. Handle expected failures explicitly; let unexpected ones reach the global filter.
- Types: no `any`, no non-null `!` to silence the compiler, no `as` casts to bypass validation.
- Async: always `await` or return promises; no floating promises; no `forEach` with async.
- Frontend: no derived data stored in state (compute with selectors), no `useEffect` to sync
  state that can be computed, no premature `useMemo`/`useCallback`, stable `key`s (not index).
- Naming: intention-revealing names, small functions, early returns over nested ifs.
- Config and secrets from env only; never hardcoded URLs, keys or fees.

## Before finishing a change
- Re-read the diff: remove leftovers, debug output, unused imports, over-broad changes.
- Lint, type-check and tests pass in the affected package.
- If something was deliberately kept simple (e.g. no webhook, polling instead), say so in one
  line in the README/PR instead of building it.
