---
'micro-batch-store': minor
---

Replace the `prepare` callback of `createAction` with `props<T>()`, in `micro-batch-store/helpers`.

```ts
// before
createAction('SET_COLOR', (color: string, origin?: 'history') => ({ color, origin }));
setColor('#3366ff', 'history');

// after
createAction('SET_COLOR', props<{ color: string; origin?: 'history' }>());
setColor({ color: '#3366ff', origin: 'history' });
```

The fields are declared once and the creator takes a single object. Optional props stay absent when the caller leaves them out, and `props<{ type: string }>()` does not compile because `type` is reserved. `createAction(type)` with no fields is unchanged.
