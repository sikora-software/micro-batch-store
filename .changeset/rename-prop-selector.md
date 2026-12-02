---
'micro-batch-store': minor
---

Rename the `prop` helper to `createPropSelector` in `micro-batch-store/helpers`. Bind it once to your state type (`const select = createPropSelector<AppState>()`) and use `select('key')` to create property selectors. Replace `prop` imports with `createPropSelector`.
