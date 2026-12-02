import { describe, expect, it, vi } from 'vitest';

import { createSelector } from '../create-selector';
import { createStore } from '../create-store';
import type { Reducer } from '../types';

type State = { count: number };
type Action = { type: 'INCREMENT' } | { type: 'SET'; value: number };

const reducer: Reducer<State, Action> = (state, action) => {
  switch (action.type) {
    case 'INCREMENT':
      return { count: state.count + 1 };
    case 'SET':
      return state.count === action.value ? state : { count: action.value };
    default:
      return state;
  }
};

describe('stress', () => {
  it('batches 100k synchronous dispatches into a single notification', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    for (let i = 0; i < 100_000; i++) store.dispatch({ type: 'INCREMENT' });
    await Promise.resolve();

    expect(store.getState().count).toBe(100_000);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith({ count: 100_000 }, { count: 0 });
  });

  it('notifies 10k subscribers once each per batch', async () => {
    const store = createStore(reducer, { count: 0 });
    const listeners = Array.from({ length: 10_000 }, () => vi.fn());
    listeners.forEach((listener) => store.subscribe(listener));

    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });
    await Promise.resolve();

    expect(listeners.every((listener) => listener.mock.calls.length === 1)).toBe(true);
  });

  it('keeps one notification per tick across many ticks', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    for (let tick = 0; tick < 1_000; tick++) {
      store.dispatch({ type: 'INCREMENT' });
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
    }

    expect(store.getState().count).toBe(2_000);
    expect(listener).toHaveBeenCalledTimes(1_000);
  });

  it('runs a 10k-long effect chain without recursion or stack overflow', () => {
    const store = createStore(reducer, { count: 0 });
    store.addEffect((action, state, _previous, { dispatch }) => {
      if (action.type === 'INCREMENT' && state.count < 10_000) dispatch({ type: 'INCREMENT' });
    });

    store.dispatch({ type: 'INCREMENT' });

    expect(store.getState().count).toBe(10_000);
  });

  it('fans out 1k effect-dispatched actions from one action in order', () => {
    const store = createStore(reducer, { count: 0 });
    const seen: number[] = [];
    store.addMiddleware((action, state) => {
      if (action.type === 'SET') seen.push(state.count);
    });
    store.addEffect((action, _state, _previous, { dispatch }) => {
      if (action.type === 'INCREMENT') for (let i = 1; i <= 1_000; i++) dispatch({ type: 'SET', value: i });
    });

    store.dispatch({ type: 'INCREMENT' });

    expect(seen).toHaveLength(1_000);
    expect(seen.every((value, index) => value === index + 1)).toBe(true);
  });

  it('never calls listeners that unsubscribed, after 50k subscribe/unsubscribe cycles', async () => {
    const store = createStore(reducer, { count: 0 });
    const survivor = vi.fn();
    const churned = vi.fn();
    store.subscribe(survivor);

    for (let i = 0; i < 50_000; i++) store.subscribe(churned)();
    store.dispatch({ type: 'INCREMENT' });
    await Promise.resolve();

    expect(churned).not.toHaveBeenCalled();
    expect(survivor).toHaveBeenCalledOnce();
  });

  it('recovers after many failed dispatches', async () => {
    const failing: Reducer<State, Action> = (state, action) => {
      if (action.type === 'SET') throw new Error('boom');
      return reducer(state, action);
    };
    const store = createStore(failing, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    for (let i = 0; i < 10_000; i++) expect(() => store.dispatch({ type: 'SET', value: i })).toThrow('boom');
    store.dispatch({ type: 'INCREMENT' });
    await Promise.resolve();

    expect(store.getState().count).toBe(1);
    expect(listener).toHaveBeenCalledOnce();
  });

  it('computes a memoized selector once for 100k reads of unchanged inputs', () => {
    const resultFunction = vi.fn((count: number) => ({ doubled: count * 2 }));
    const selectDoubled = createSelector([(state: State) => state.count], resultFunction);
    const state = { count: 21 };

    const first = selectDoubled(state);
    for (let i = 0; i < 100_000; i++) expect(selectDoubled({ count: 21 })).toBe(first);

    expect(resultFunction).toHaveBeenCalledOnce();
  });

  it('stays fast: 100k dispatches with a subscriber, middleware and effect finish well under a second', async () => {
    const store = createStore(reducer, { count: 0 });
    store.subscribe(() => undefined);
    store.addMiddleware(() => undefined);
    store.addEffect(() => undefined);

    const start = performance.now();
    for (let i = 0; i < 100_000; i++) store.dispatch({ type: 'INCREMENT' });
    await Promise.resolve();
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(1_000);
  });
});
