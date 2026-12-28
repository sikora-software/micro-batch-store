import type { Effect, Listener, Reducer, SelectionListener, Selector, Store } from './types';

type Handler<TArgs extends unknown[]> = (...args: TArgs) => void;

const register = <TArgs extends unknown[]>(handlers: Set<Handler<TArgs>>, handler: Handler<TArgs>): (() => void) => {
  const entry: Handler<TArgs> = (...args) => handler(...args);
  handlers.add(entry);
  return () => void handlers.delete(entry);
};

const notify = <TArgs extends unknown[]>(handlers: Set<Handler<TArgs>>, ...args: TArgs): void => {
  for (const handler of [...handlers]) {
    if (!handlers.has(handler)) continue;
    try {
      handler(...args);
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }
};

export const createStore = <S, A>(reducer: Reducer<S, A>, initialState: S): Store<S, A> => {
  let currentState = initialState;

  const listeners = new Set<Listener<S>>();
  const effects = new Set<Effect<S, A>>();

  let batchPrevState = initialState;
  let hasPendingBatch = false;
  let notifyScheduled = false;
  let isDispatching = false;
  const actionQueue: A[] = [];

  const flushNotify = (): void => {
    notifyScheduled = false;
    if (!hasPendingBatch) return;

    const previousState = batchPrevState;
    const state = currentState;
    batchPrevState = state;
    hasPendingBatch = false;

    if (previousState === state) return;

    notify(listeners, state, previousState);
  };

  const scheduleNotify = (): void => {
    if (notifyScheduled) return;
    notifyScheduled = true;
    queueMicrotask(flushNotify);
  };

  const getState = (): S => currentState;

  const dispatch = (action: A): void => {
    actionQueue.push(action);
    if (isDispatching) return;

    isDispatching = true;
    try {
      for (const queuedAction of actionQueue) {
        const previousState = currentState;

        if (!hasPendingBatch) {
          batchPrevState = previousState;
          hasPendingBatch = true;
        }
        currentState = reducer(currentState, queuedAction);
        scheduleNotify();

        notify(effects, queuedAction, currentState, previousState, { dispatch, getState });
      }
    } finally {
      actionQueue.length = 0;
      isDispatching = false;
    }
  };

  const subscribe = (listener: Listener<S>): (() => void) => register(listeners, listener);

  const watch = <T>(selector: Selector<S, T>, current: T, listener: SelectionListener<T>): (() => void) =>
    subscribe((state) => {
      const previousValue = current;
      current = selector(state);
      if (!Object.is(current, previousValue)) listener(current, previousValue);
    });

  const select = <T>(selector: Selector<S, T>, listener: SelectionListener<T, T | undefined>): (() => void) => {
    const value = selector(currentState);
    listener(value, undefined);
    return watch(selector, value, listener);
  };

  const selectChanges = <T>(selector: Selector<S, T>, listener: SelectionListener<T>): (() => void) =>
    watch(selector, selector(currentState), listener);

  const addEffect = (effect: Effect<S, A>): (() => void) => register(effects, effect);

  return { getState, dispatch, subscribe, select, selectChanges, addEffect };
};
