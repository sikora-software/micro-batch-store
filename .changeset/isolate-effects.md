---
'micro-batch-store': minor
---

An effect that throws no longer stops the other effects or the queued follow-up actions, and no longer makes `dispatch()` throw. Its error is rethrown in its own microtask, like a subscriber's. A throwing reducer still makes `dispatch()` throw.

Memoized selectors return their cached result right away when called again with the same state object, so selectors built on each other no longer repeat their shared inputs.

Breaking:

- `addMiddleware()` and the `Middleware` type are removed. Use `addEffect()`, which receives the same arguments. Effects run in registration order, so add one first if it has to run before the others.
- The `version` export is removed.

Fixes:

- Registering the same function twice with `subscribe()` or `addEffect()` creates two independent registrations. Removing one used to remove both.
- A subscriber added during a notification starts with the next batch, and an effect added by another effect starts with the next action.
- The package no longer declares a minimum Node version, which caused install warnings in browser projects.
- Declaration maps that pointed to source files missing from the package are no longer published.
