---
'micro-batch-store': minor
---

Added the optional `micro-batch-store/test` entry point with `flush()`: a promise that resolves once subscribers were notified for everything dispatched so far, for tests (`store.dispatch(...); await flush();`).
