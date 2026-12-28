# micro-batch-store

## 0.10.0

### Minor Changes

- 731a747: An effect that throws no longer stops the other effects or the queued follow-up actions, and no longer makes `dispatch()` throw. Its error is rethrown in its own microtask, like a subscriber's. A throwing reducer still makes `dispatch()` throw.

  Memoized selectors return their cached result right away when called again with the same state object, so selectors built on each other no longer repeat their shared inputs.

  Breaking:

  - `addMiddleware()` and the `Middleware` type are removed. Use `addEffect()`, which receives the same arguments. Effects run in registration order, so add one first if it has to run before the others.
  - The `version` export is removed.

  Fixes:

  - Registering the same function twice with `subscribe()` or `addEffect()` creates two independent registrations. Removing one used to remove both.
  - A subscriber added during a notification starts with the next batch, and an effect added by another effect starts with the next action.
  - The package no longer declares a minimum Node version, which caused install warnings in browser projects.
  - Declaration maps that pointed to source files missing from the package are no longer published.

## 0.9.0

### Minor Changes

- 9a75752: `select()` now always calls the listener right away with the current value, then on every change. `previousValue` is `undefined` on that first call, so its type is `T | undefined`.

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

## 0.8.0

### Minor Changes

- 407b2b6: `select()` accepts `{ immediate: true }` to also call the listener right away with the current value (`previousValue` is `undefined` on that call).

  `select()` now remembers the last value of each subscription instead of running the selector on the previous state again. A memoized selector shared by several subscriptions is computed once per change, and all of them receive the same object. Before, the subscriptions evicted each other's one-entry cache, so 10 subscriptions meant 19 computations.

  The selector now also runs once when you subscribe. A selection added while a batch is pending starts from the current state, so it is no longer notified about changes dispatched before it subscribed.

## 0.7.1

### Patch Changes

- f046978: Rework the README quick start into a full showcase (actions, reducer, effect, derived selector and a batched burst), add a separate "The basic store" section, and fix the stale `setColor` call in the testing example.

## 0.7.0

### Minor Changes

- 6c2aacf: Replace the `prepare` callback of `createAction` with `props<T>()`, in `micro-batch-store/helpers`.

  ```ts
  // before
  createAction('SET_COLOR', (color: string, origin?: 'history') => ({ color, origin }));
  setColor('#3366ff', 'history');

  // after
  createAction('SET_COLOR', props<{ color: string; origin?: 'history' }>());
  setColor({ color: '#3366ff', origin: 'history' });
  ```

  The fields are declared once and the creator takes a single object. Optional props stay absent when the caller leaves them out, and `props<{ type: string }>()` does not compile because `type` is reserved. `createAction(type)` with no fields is unchanged.

## 0.6.1

### Patch Changes

- 5792c42: Improve the README: link the live demo and uicolor.dev, add a "Why" section, document error behavior, and fix the quick-start reducer so it typechecks.

## 0.6.0

### Minor Changes

- 8886412: Rename the `prop` helper to `createPropSelector` in `micro-batch-store/helpers`. Bind it once to your state type (`const select = createPropSelector<AppState>()`) and use `select('key')` to create property selectors. Replace `prop` imports with `createPropSelector`.

## 0.5.0

### Minor Changes

- 6677949: Added the optional `micro-batch-store/test` entry point with `flush()`: a promise that resolves once subscribers were notified for everything dispatched so far, for tests (`store.dispatch(...); await flush();`).

## 0.4.0

### Minor Changes

- 62c754d: Added the optional `micro-batch-store/helpers` entry point with `createAction()` (flat action creators with `.type` and a `.match()` type guard), the `ActionOf` type that derives an action union from a set of creators, and `prop<State>()(key)` property selectors. The main entry point is unchanged, so apps that do not import helpers pay nothing.

## 0.3.1

### Patch Changes

- cabc8d0: `createSelector()` now types its state as the intersection of all input selectors' state types, so a state missing something one of the input selectors needs is a type error. Before, only the first input selector's state was checked.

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
