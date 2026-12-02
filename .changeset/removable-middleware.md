---
'micro-batch-store': minor
---

`addMiddleware()` now returns a removal function, like `addEffect()`. Existing code that ignores the return value keeps working. Registering the same middleware function twice now runs it once.
