# micro-batch-store

[![npm version](https://img.shields.io/npm/v/micro-batch-store.svg?style=flat-square)](https://www.npmjs.com/package/micro-batch-store)
[![license](https://img.shields.io/npm/l/micro-batch-store.svg?style=flat-square)](https://github.com/sikora-software/micro-batch-store/blob/main/LICENSE)

A small, dependency-free state store with synchronous reducers and action effects, plus microtask-batched subscriber notifications and selections. Under 1 KB gzipped.

**[Live demo](https://micro-batch-store-demo.vercel.app/)**: thousands of cells, each subscribed to its own slice of state, repainted by hundreds of actions per frame. The demo alternates between a naive store and micro-batch-store with live fps and frame-time meters. Its source is in [`examples/demo`](examples/demo).

Used in production by [uicolor.dev](https://uicolor.dev), a UI color tool.

## Why

Many simple stores notify every subscriber on every dispatch. When one task dispatches a burst of actions, such as a bulk import, a loop over a batch of messages or an effect with follow-up actions, each subscriber and selector runs once per action.

micro-batch-store reduces state synchronously, so `getState()` is always current, and notifies subscribers once per microtask with the final state. Selections run once per batch and call their listener only when the selected value changed.

## Installation

```sh
npm install micro-batch-store
```

## Quick start

A tiny color app in one file: typed actions, a reducer, an effect, a derived selector, and a burst of 360 dispatches that repaints once.

```ts
import { createSelector, createStore, type Reducer } from 'micro-batch-store';
import { type ActionOf, createAction, createPropSelector, props } from 'micro-batch-store/helpers';

// 1. Describe what can happen
const actions = {
  setHue: createAction('SET_HUE', props<{ hue: number }>()),
  toggleTheme: createAction('TOGGLE_THEME'),
  randomize: createAction('RANDOMIZE'),
};
type Action = ActionOf<typeof actions>;

// 2. Decide how state changes
type State = { hue: number; theme: 'light' | 'dark' };

const reducer: Reducer<State, Action> = (state, action) => {
  if (actions.setHue.match(action)) return { ...state, hue: action.hue };
  if (actions.toggleTheme.match(action)) return { ...state, theme: state.theme === 'dark' ? 'light' : 'dark' };
  return state;
};

const initialState: State = { hue: 210, theme: 'dark' };
const store = createStore(reducer, initialState);

// 3. React to actions
store.addEffect((action, _state, _previousState, { dispatch }) => {
  if (actions.randomize.match(action)) dispatch(actions.setHue({ hue: Math.floor(Math.random() * 360) }));
});

// 4. Derive a value and observe it
const select = createPropSelector<State>();
const selectSwatch = createSelector(
  [select('hue'), select('theme')],
  (hue, theme) => `hsl(${hue} 80% ${theme === 'dark' ? 60 : 40}%)`,
);

store.select(selectSwatch, (color) => {
  document.body.style.background = color;
});

// 5. Dispatch a burst: state is current immediately, subscribers run once
for (let hue = 0; hue < 360; hue++) store.dispatch(actions.setHue({ hue }));

console.log(store.getState().hue); // 359
// The listener ran once on select() with the initial color, and runs once more, in a microtask, with the final one.
```

The rest of this page breaks that example down: the [basic store](#the-basic-store) works on its own, and the [helpers](#helpers-optional) are optional sugar on top.

## The basic store

The core needs no helpers: actions are plain objects and the reducer is a plain function.

```ts
import { createStore, type Reducer } from 'micro-batch-store';

type State = { count: number; step: number };
type Action = { type: 'INCREMENT' } | { type: 'ADD'; amount: number } | { type: 'RESET' };

const reducer: Reducer<State, Action> = (state, action) => {
  switch (action.type) {
    case 'INCREMENT':
      return { ...state, count: state.count + state.step };
    case 'ADD':
      return { ...state, count: state.count + action.amount };
    case 'RESET':
      return { ...state, count: 0 };
  }
};

const store = createStore(reducer, { count: 0, step: 1 });

store.subscribe((state, previousState) => {
  console.log(`${previousState.count} -> ${state.count}`);
});

store.dispatch({ type: 'INCREMENT' });
store.dispatch({ type: 'ADD', amount: 10 });

console.log(store.getState().count); // 11; state updates synchronously
// The subscriber runs once in a microtask: 0 -> 11
```

## Dispatch and notification timing

Each dispatched action is reduced synchronously, then effects run in registration order. Effects observe actions in dispatch order. `getState()` returns the state after the current action has been reduced.

Subscribers and selections are notified in a queued microtask. Synchronous dispatches before that microtask are treated as one state batch. Subscribers are skipped if the final state is the same object as the state at the start of the batch; selectors notify only when their selected values differ by `Object.is`.

Separate browser events, such as the `pointermove` events of a drag, are separate tasks, so each one gets its own notification. To do the work at most once per frame, collect them with `requestAnimationFrame` before dispatching.

A listener that dispatches starts a new batch, which is delivered in the next microtask. A listener that dispatches on every notification never ends and freezes the page: guard it with a condition on the state.

A subscriber added during a notification starts with the next batch, and an effect added by another effect starts with the next action. Registering the same function twice creates two independent registrations.

If an effect dispatches another action, the store queues it until all effects for the current action have finished. Queued actions are reduced in order before the outermost `dispatch()` returns. This avoids recursive effect execution while preserving action order.

## Selecting state

Use `select()` to observe a value from state. The listener is called right away with the current value, then after every committed batch in which the value changed, so the first render and later updates share one function. The selector runs once when you subscribe and once per batch; each subscription remembers its last value and compares with `Object.is`.

```ts
const unsubscribe = store.select(
  (state) => state.count,
  (count, previousCount) => {
    console.log(`${previousCount} -> ${count}`);
  },
);

unsubscribe();
```

`previousValue` is `undefined` on the first call. Use `selectChanges()` to skip that call and only hear about changes:

```ts
store.selectChanges(
  (state) => state.count,
  (count, previousCount) => {
    console.log(`${previousCount} -> ${count}`);
  },
);
```

### Memoized selectors

Use `createSelector()` when deriving a value is expensive or returns a new array or object. It reruns the result function only when one of its input selector results changes by `Object.is`.

```ts
import { createSelector } from 'micro-batch-store';

const selectCount = (state: State) => state.count;
const selectStep = (state: State) => state.step;

const selectProgress = createSelector([selectCount, selectStep], (count, step) => ({ count, steps: count / step }));
```

Each selector instance keeps a one-entry cache. Any number of `select()` subscriptions can share it: the result is computed once per change and they all receive the same object. Calling a selector again with the same state object returns the cached result without running its input selectors, so selectors can build on each other cheaply. Keep input selectors focused on reading stable state values, and put the derived calculation in the result function. The returned selector accepts any state that satisfies all of its input selectors.

## Effects

Effects run synchronously after the reducer, once per dispatched action. They receive that action, the resulting state, the previous state, and a context with `dispatch()` and `getState()`. Use them for action-driven workflows, follow-up actions, and cross-cutting work such as logging or persistence.

```ts
const removeEffect = store.addEffect((action, _state, _previousState, { dispatch }) => {
  if (action.type === 'RESET') {
    dispatch({ type: 'ADD', amount: 10 });
  }
});

removeEffect();
```

The follow-up action is processed after the current action's effects finish. Subscribers then receive the resulting state once in their scheduled microtask. Use memoized selectors for derived state instead of dispatching duplicate derived data into the store.

An effect can also keep `dispatch()` and call it later, for example after a request finishes. An effect that dispatches on every action it receives, including its own, never ends: guard follow-up dispatches with a condition on the action or the state.

## Errors

- If the reducer throws, `dispatch()` rethrows the error. The state stays as it was, actions that were already reduced stay applied, queued follow-up actions are discarded, and the store stays usable.
- An effect, subscriber or selection listener that throws does not stop the others, or the follow-up actions already queued. Each error is rethrown in its own microtask, so it reaches the global error handler like any uncaught exception without affecting the store.
- The first call of a `select()` listener is part of `select()` itself: if it throws, `select()` throws and nothing is subscribed.

## Helpers (optional)

`micro-batch-store/helpers` is a separate entry point. Importing only `micro-batch-store` never includes it, so you pay for it only when you use it (about 200 B gzipped).

### Action creators

`createAction(type, props<Props>())` declares an action once: the fields are written a single time, and the creator takes one object with them.

```ts
import { createAction, props, type ActionOf } from 'micro-batch-store/helpers';

export const actions = {
  reset: createAction('RESET'),
  setColor: createAction('SET_COLOR', props<{ color: string; origin?: 'history' }>()),
};

export type Action = ActionOf<typeof actions>;

actions.setColor({ color: '#3366ff' }); // { type: 'SET_COLOR', color: '#3366ff' }
actions.setColor.type; // 'SET_COLOR'
```

The action is flat, optional props stay absent when the caller leaves them out, and `type` can never be overridden (`props<{ type: string }>()` does not compile). With no required props the argument is optional.

Each creator has a `match()` type guard that narrows an action, for example inside a reducer or an effect:

```ts
store.addEffect((action, _state, _previousState, { dispatch }) => {
  if (actions.setColor.match(action)) dispatch(actions.reset());
});
```

### Property selectors

`createPropSelector<State>()` returns a function that creates a selector for one property by key, so you do not repeat `(state) => state.x`. Bind it once to your state type and reuse it.

```ts
import { createPropSelector } from 'micro-batch-store/helpers';

const select = createPropSelector<State>();
const selectColor = select('color');
```

## Testing utilities (optional)

`micro-batch-store/test` is another separate entry point, meant for tests only.

`flush()` returns a promise that resolves after the store has notified its subscribers for everything dispatched so far.

```ts
import { flush } from 'micro-batch-store/test';

store.dispatch(actions.setColor({ color: '#3366ff' }));
await flush();

expect(listener).toHaveBeenCalledOnce();
```

## API

- `createStore(reducer, initialState)` creates a store.
- `getState()` returns the current state.
- `dispatch(action)` runs the reducer and action handlers synchronously, then schedules subscriber notification.
- `subscribe(listener)` listens for committed state batches and returns an unsubscribe function.
- `select(selector, listener)` calls the listener with a selected value now and whenever it changes, and returns an unsubscribe function.
- `selectChanges(selector, listener)` calls the listener only when the selected value changes, and returns an unsubscribe function.
- `addEffect(effect)` registers a per-action effect and returns a removal function.
- `createSelector(inputs, result)` creates a memoized derived-state selector.
- `createAction`, `props`, `ActionOf` and `createPropSelector` come from `micro-batch-store/helpers`; `flush` comes from `micro-batch-store/test`.

All types are exported: `Reducer`, `Store`, `Listener`, `Effect`, `EffectContext`, `Selector` and `SelectionListener`.

---

## Author

Created and maintained by [Mateusz Sikora](https://sikora.software).

## License

MIT
