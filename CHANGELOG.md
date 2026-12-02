# micro-batch-store

## 0.3.0

### Minor Changes

- 719f5b8: `addMiddleware()` now returns a removal function, like `addEffect()`. Existing code that ignores the return value keeps working. Registering the same middleware function twice now runs it once.

## 0.2.1

### Patch Changes

- 404427e: A throwing subscriber no longer stops later subscribers from being notified. Every listener runs for each batch, and each error is rethrown in its own microtask, so none is lost and all surface as uncaught errors.

## 0.2.0

### Minor Changes

- 595a2e2: Added effects and selectors

## 0.1.2

### Patch Changes

- 0ca684c: Update dependencies

## 0.1.1

### Patch Changes

- b912f32: Update dependencies

## 0.1.0

### Minor Changes

- f2cecb0: Stable documented public API
