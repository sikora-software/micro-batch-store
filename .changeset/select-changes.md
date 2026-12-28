---
'micro-batch-store': minor
---

`select()` now always calls the listener right away with the current value, then on every change. `previousValue` is `undefined` on that first call, so its type is `T | undefined`.

The new `selectChanges()` calls the listener only when the selected value changes, as `select()` did by default before.

```ts
// before
store.select(selectTheme, render, { immediate: true });
store.select(selectTheme, track);

// after
store.select(selectTheme, render);
store.selectChanges(selectTheme, track);
```

Breaking: the `immediate` option and the `SelectOptions` type are removed. Remove `{ immediate: true }`, and replace `select()` without it by `selectChanges()` where the extra first call is not wanted.
