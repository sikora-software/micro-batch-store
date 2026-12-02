---
'micro-batch-store': patch
---

A throwing subscriber no longer stops later subscribers from being notified. Every listener runs for each batch, and each error is rethrown in its own microtask, so none is lost and all surface as uncaught errors.
