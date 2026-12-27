---
'micro-batch-store': minor
---

`select()` accepts `{ immediate: true }` to also call the listener right away with the current value (`previousValue` is `undefined` on that call).

`select()` now remembers the last value of each subscription instead of running the selector on the previous state again. A memoized selector shared by several subscriptions is computed once per change, and all of them receive the same object. Before, the subscriptions evicted each other's one-entry cache, so 10 subscriptions meant 19 computations.

The selector now also runs once when you subscribe. A selection added while a batch is pending starts from the current state, so it is no longer notified about changes dispatched before it subscribed.
