import { afterEach, describe, it, expect, vi } from 'vitest';

import { createSelector } from '../create-selector';
import { createStore } from '../create-store';
import type { EffectContext, Reducer } from '../types';

describe('micro-batch-store core', () => {
  type State = { count: number };
  type Action = { type: 'INCREMENT' } | { type: 'DECREMENT' } | { type: 'SET'; value: number };

  const reducer: Reducer<State, Action> = (state, action) => {
    switch (action.type) {
      case 'INCREMENT':
        return { count: state.count + 1 };
      case 'DECREMENT':
        return { count: state.count - 1 };
      case 'SET':
        return state.count === action.value ? state : { count: action.value };
      default:
        return state;
    }
  };

  it('should update state synchronously', () => {
    const store = createStore(reducer, { count: 0 });
    store.dispatch({ type: 'INCREMENT' });
    expect(store.getState().count).toBe(1);
  });

  it('should batch multiple notifications into a single microtask', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });

    expect(store.getState().count).toBe(3);

    expect(listener).not.toHaveBeenCalled();

    await Promise.resolve();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ count: 3 }, { count: 0 });
  });

  it('should not notify if the state has not changed', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: 'SET', value: 0 });

    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });

  it('should run effects once per action in dispatch order', () => {
    const store = createStore(reducer, { count: 0 });
    const effect = vi.fn(
      (_action: Action, _state: State, _previous: State, _context: EffectContext<State, Action>) => 0,
    );
    const removeEffect = store.addEffect(effect);

    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });

    expect(store.getState().count).toBe(2);
    expect(effect).toHaveBeenCalledTimes(2);
    expect(effect.mock.calls[0]?.slice(0, 3)).toEqual([{ type: 'INCREMENT' }, { count: 1 }, { count: 0 }]);
    expect(effect.mock.calls[1]?.slice(0, 3)).toEqual([{ type: 'INCREMENT' }, { count: 2 }, { count: 1 }]);
    removeEffect();
  });

  it('should queue effect-dispatched actions until all effects finish for the current action', () => {
    const store = createStore(reducer, { count: 0 });
    const order: string[] = [];
    store.addEffect((action, state, _previous, context) => {
      order.push(`first:${action.type}`);
      if (action.type === 'INCREMENT') context.dispatch({ type: 'SET', value: state.count + 1 });
    });
    store.addEffect((action) => order.push(`second:${action.type}`));

    store.dispatch({ type: 'INCREMENT' });

    expect(store.getState().count).toBe(2);
    expect(order).toEqual(['first:INCREMENT', 'second:INCREMENT', 'first:SET', 'second:SET']);
  });

  it('should run action effects when the reducer leaves state unchanged', async () => {
    const store = createStore(reducer, { count: 0 });
    const effect = vi.fn();
    const listener = vi.fn();
    store.addEffect(effect);
    store.subscribe(listener);

    store.dispatch({ type: 'SET', value: 0 });

    expect(effect).toHaveBeenCalledOnce();

    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });

  it('should select derived values from batched state updates', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.selectChanges((state) => state.count % 2, listener);

    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });
    store.dispatch({ type: 'INCREMENT' });
    expect(listener).not.toHaveBeenCalled();

    await Promise.resolve();

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(1, 0);
  });

  it('should allow unsubscribing', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    unsubscribe();
    store.dispatch({ type: 'INCREMENT' });

    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();
  });

  describe('registration', () => {
    it('should keep a second registration of the same subscriber when the first is removed', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      const removeFirst = store.subscribe(listener);
      store.subscribe(listener);

      removeFirst();
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(listener).toHaveBeenCalledOnce();
    });

    it('should ignore a repeated removal and leave the other registration in place', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      const removeFirst = store.subscribe(listener);
      const removeSecond = store.subscribe(listener);

      removeFirst();
      removeFirst();
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener).toHaveBeenCalledOnce();

      listener.mockClear();
      removeSecond();
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener).not.toHaveBeenCalled();
    });

    it('should keep a second registration of the same effect when the first is removed', () => {
      const store = createStore(reducer, { count: 0 });
      const effect = vi.fn();
      const removeFirst = store.addEffect(effect);
      store.addEffect(effect);

      removeFirst();
      store.dispatch({ type: 'INCREMENT' });
      expect(effect).toHaveBeenCalledOnce();
    });

    it('should start a subscriber added during a notification with the next batch', async () => {
      const store = createStore(reducer, { count: 0 });
      const added = vi.fn();
      const remove = store.subscribe(() => {
        remove();
        store.subscribe(added);
      });

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(added).not.toHaveBeenCalled();

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(added.mock.calls).toEqual([[{ count: 2 }, { count: 1 }]]);
    });

    it('should start an effect added by another effect with the next action', () => {
      const store = createStore(reducer, { count: 0 });
      const added = vi.fn();
      const remove = store.addEffect(() => {
        remove();
        store.addEffect((_action, state) => void added(state.count));
      });

      store.dispatch({ type: 'INCREMENT' });
      expect(added).not.toHaveBeenCalled();

      store.dispatch({ type: 'INCREMENT' });
      expect(added.mock.calls).toEqual([[2]]);
    });

    it('should not call a subscriber removed by an earlier one in the same notification', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      let remove = (): void => undefined;
      store.subscribe(() => remove());
      remove = store.subscribe(listener);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('notification batching', () => {
    it('should start each batch from the state the previous batch ended with', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      store.subscribe(listener);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      store.dispatch({ type: 'INCREMENT' });
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(listener).toHaveBeenCalledTimes(2);
      expect(listener).toHaveBeenNthCalledWith(1, { count: 1 }, { count: 0 });
      expect(listener).toHaveBeenNthCalledWith(2, { count: 3 }, { count: 1 });
    });

    it('should skip subscribers when the batch ends on the same state object it started with', async () => {
      const a = { on: false };
      const b = { on: true };
      const toggle: Reducer<typeof a, 'TOGGLE'> = (state) => (state === a ? b : a);
      const store = createStore(toggle, a);
      const listener = vi.fn();
      store.subscribe(listener);

      store.dispatch('TOGGLE');
      store.dispatch('TOGGLE');
      await Promise.resolve();

      expect(store.getState()).toBe(a);
      expect(listener).not.toHaveBeenCalled();
    });

    it('should call every subscriber once with the same arguments', async () => {
      const store = createStore(reducer, { count: 0 });
      const first = vi.fn();
      const second = vi.fn();
      store.subscribe(first);
      store.subscribe(second);

      store.dispatch({ type: 'INCREMENT' });
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(first).toHaveBeenCalledOnce();
      expect(second).toHaveBeenCalledOnce();
      expect(first.mock.calls[0]).toEqual([{ count: 2 }, { count: 0 }]);
      expect(second.mock.calls[0]).toEqual(first.mock.calls[0]);
    });

    it('should not call a subscriber that unsubscribed before the microtask ran', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      const unsubscribe = store.subscribe(listener);

      store.dispatch({ type: 'INCREMENT' });
      unsubscribe();
      await Promise.resolve();

      expect(listener).not.toHaveBeenCalled();
    });

    it('should deliver the pending batch to a subscriber added before the microtask', async () => {
      const store = createStore(reducer, { count: 0 });
      const late = vi.fn();

      store.dispatch({ type: 'INCREMENT' });
      store.subscribe(late);
      await Promise.resolve();

      expect(late).toHaveBeenCalledOnce();
      expect(late).toHaveBeenCalledWith({ count: 1 }, { count: 0 });
    });

    it('should batch actions dispatched by effects into one notification', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      store.addEffect((action, state, _previous, { dispatch }) => {
        if (action.type === 'INCREMENT' && state.count < 2) dispatch({ type: 'INCREMENT' });
      });
      store.subscribe(listener);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(store.getState().count).toBe(2);
      expect(listener).toHaveBeenCalledOnce();
      expect(listener).toHaveBeenCalledWith({ count: 2 }, { count: 0 });
    });
  });

  describe('effects', () => {
    it('should stop running an effect once it is removed', () => {
      const store = createStore(reducer, { count: 0 });
      const effect = vi.fn();
      const remove = store.addEffect(effect);

      store.dispatch({ type: 'INCREMENT' });
      remove();
      store.dispatch({ type: 'INCREMENT' });

      expect(effect).toHaveBeenCalledOnce();
    });

    it('should expose the current state through the effect context', () => {
      const store = createStore(reducer, { count: 0 });
      const seen: number[] = [];
      store.addEffect((_action, _state, _previous, { getState }) => seen.push(getState().count));

      store.dispatch({ type: 'INCREMENT' });
      store.dispatch({ type: 'INCREMENT' });

      expect(seen).toEqual([1, 2]);
    });

    it('should reduce effect-dispatched actions in order after the triggering action', () => {
      const store = createStore(reducer, { count: 0 });
      const seen: number[] = [];
      store.addEffect((action, _state, _previous, { dispatch }) => {
        if (action.type === 'INCREMENT') {
          dispatch({ type: 'SET', value: 10 });
          dispatch({ type: 'SET', value: 20 });
        }
      });
      store.addEffect((_action, state) => seen.push(state.count));

      store.dispatch({ type: 'INCREMENT' });

      expect(seen).toEqual([1, 10, 20]);
      expect(store.getState().count).toBe(20);
    });
  });

  describe('errors', () => {
    it('should rethrow a reducer error, leave the state unchanged and keep the store usable', () => {
      const failing: Reducer<State, Action> = (state, action) => {
        if (action.type === 'SET') throw new Error('boom');
        return reducer(state, action);
      };
      const store = createStore(failing, { count: 0 });

      expect(() => store.dispatch({ type: 'SET', value: 1 })).toThrow('boom');
      expect(store.getState()).toEqual({ count: 0 });

      store.dispatch({ type: 'INCREMENT' });
      expect(store.getState().count).toBe(1);
    });

    it('should drop queued actions when a follow-up action makes the reducer throw', () => {
      const failing: Reducer<State, Action> = (state, action) => {
        if (action.type === 'SET') throw new Error('boom');
        return reducer(state, action);
      };
      const store = createStore(failing, { count: 0 });
      const remove = store.addEffect((action, _state, _previous, { dispatch }) => {
        if (action.type !== 'INCREMENT') return;
        dispatch({ type: 'SET', value: 1 });
        dispatch({ type: 'DECREMENT' });
      });

      expect(() => store.dispatch({ type: 'INCREMENT' })).toThrow('boom');
      expect(store.getState().count).toBe(1);

      remove();
      store.dispatch({ type: 'INCREMENT' });
      expect(store.getState().count).toBe(2);
    });
  });

  describe('effect and listener errors', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const captureMicrotasks = (): (() => void)[] => {
      const tasks: (() => void)[] = [];
      vi.stubGlobal('queueMicrotask', (task: () => void) => tasks.push(task));
      return tasks;
    };

    it('should run the other effects and follow-up actions when an effect throws', () => {
      const tasks = captureMicrotasks();
      const store = createStore(reducer, { count: 0 });
      const after = vi.fn();
      const listener = vi.fn();
      store.addEffect((action, _state, _previous, { dispatch }) => {
        if (action.type !== 'INCREMENT') return;
        dispatch({ type: 'SET', value: 100 });
        throw new Error('effect failed');
      });
      store.addEffect((action) => void after(action.type));
      store.subscribe(listener);

      expect(() => store.dispatch({ type: 'INCREMENT' })).not.toThrow();
      expect(store.getState().count).toBe(100);
      expect(after.mock.calls).toEqual([['INCREMENT'], ['SET']]);

      tasks[0]?.();
      expect(listener.mock.calls).toEqual([[{ count: 100 }, { count: 0 }]]);
      expect(tasks).toHaveLength(2);
      expect(() => tasks[1]?.()).toThrow('effect failed');
    });

    it('should call every listener even when an earlier one throws', () => {
      const tasks = captureMicrotasks();
      const store = createStore(reducer, { count: 0 });
      const after = vi.fn();
      store.subscribe(() => {
        throw new Error('listener failed');
      });
      store.subscribe(after);

      store.dispatch({ type: 'INCREMENT' });
      tasks[0]?.();

      expect(after).toHaveBeenCalledWith({ count: 1 }, { count: 0 });
    });

    it('should report every listener error in its own microtask', () => {
      const tasks = captureMicrotasks();
      const store = createStore(reducer, { count: 0 });
      store.subscribe(() => {
        throw new Error('first');
      });
      store.subscribe(() => {
        throw new Error('second');
      });

      store.dispatch({ type: 'INCREMENT' });
      expect(() => tasks[0]?.()).not.toThrow();

      expect(tasks).toHaveLength(3);
      expect(() => tasks[1]?.()).toThrow('first');
      expect(() => tasks[2]?.()).toThrow('second');
    });

    it('should keep batching and notifying after a listener threw', () => {
      const tasks = captureMicrotasks();
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      let shouldThrow = true;
      store.subscribe(() => {
        if (shouldThrow) throw new Error('listener failed');
      });
      store.subscribe(listener);

      store.dispatch({ type: 'INCREMENT' });
      tasks[0]?.();
      shouldThrow = false;
      store.dispatch({ type: 'INCREMENT' });
      tasks[2]?.();

      expect(listener).toHaveBeenCalledTimes(2);
      expect(listener).toHaveBeenLastCalledWith({ count: 2 }, { count: 1 });
    });
  });

  describe('selectChanges', () => {
    it('should not call the listener when the selected value is unchanged', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      store.selectChanges((state) => state.count > 100, listener);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(listener).not.toHaveBeenCalled();
    });

    it('should pass the previous selected value from the previous batch', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      store.selectChanges((state) => state.count, listener);

      store.dispatch({ type: 'SET', value: 5 });
      await Promise.resolve();
      store.dispatch({ type: 'SET', value: 7 });
      await Promise.resolve();

      expect(listener).toHaveBeenNthCalledWith(1, 5, 0);
      expect(listener).toHaveBeenNthCalledWith(2, 7, 5);
    });

    it('should stop notifying after unsubscribing', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      const unsubscribe = store.selectChanges((state) => state.count, listener);

      unsubscribe();
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(listener).not.toHaveBeenCalled();
    });

    it('should compare selected values with Object.is', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();
      store.selectChanges((state) => ({ count: state.count }), listener);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();

      expect(listener).toHaveBeenCalledOnce();
    });

    it('should start from the state at subscription, not from the start of a pending batch', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();

      store.dispatch({ type: 'INCREMENT' });
      store.selectChanges((state) => state.count, listener);
      await Promise.resolve();
      expect(listener).not.toHaveBeenCalled();

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener.mock.calls).toEqual([[2, 1]]);
    });

    it('should run a memoized selector shared by many subscriptions once per change', async () => {
      const store = createStore(reducer, { count: 0 });
      const compute = vi.fn((count: number) => ({ count }));
      const selector = createSelector([(state: State) => state.count], compute);
      const listeners = Array.from({ length: 10 }, () => vi.fn());
      listeners.forEach((listener, index) =>
        index % 2 ? store.select(selector, listener) : store.selectChanges(selector, listener),
      );
      expect(compute).toHaveBeenCalledOnce();

      for (let change = 1; change <= 3; change++) {
        compute.mockClear();
        store.dispatch({ type: 'INCREMENT' });
        await Promise.resolve();

        expect(compute).toHaveBeenCalledOnce();
        const values = listeners.map((listener) => listener.mock.lastCall?.[0] as unknown);
        expect(new Set(values).size).toBe(1);
      }
    });

    it('should remember the new value even when the listener throws', () => {
      const tasks: (() => void)[] = [];
      vi.stubGlobal('queueMicrotask', (task: () => void) => tasks.push(task));
      try {
        const store = createStore(reducer, { count: 0 });
        const listener = vi.fn().mockImplementationOnce(() => {
          throw new Error('listener failed');
        });
        store.selectChanges((state) => state.count, listener);

        store.dispatch({ type: 'INCREMENT' });
        tasks[0]?.();
        store.dispatch({ type: 'INCREMENT' });
        tasks[2]?.();

        expect(listener.mock.calls).toEqual([
          [1, 0],
          [2, 1],
        ]);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('select', () => {
    it('should call the listener synchronously with the current value, then on changes', async () => {
      const store = createStore(reducer, { count: 3 });
      const listener = vi.fn();
      const unsubscribe = store.select((state) => state.count, listener);
      expect(listener.mock.calls).toEqual([[3, undefined]]);

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener.mock.calls).toEqual([
        [3, undefined],
        [4, 3],
      ]);

      unsubscribe();
      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('should not repeat a value already delivered when a batch was pending', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn();

      store.dispatch({ type: 'INCREMENT' });
      store.select((state) => state.count, listener);
      await Promise.resolve();

      expect(listener.mock.calls).toEqual([[1, undefined]]);
    });

    it('should deliver a change the listener dispatches during the first call', async () => {
      const store = createStore(reducer, { count: 0 });
      const seen: number[] = [];
      store.select(
        (state) => state.count,
        (count) => {
          seen.push(count);
          if (count === 0) store.dispatch({ type: 'INCREMENT' });
        },
      );
      await Promise.resolve();

      expect(seen).toEqual([0, 1]);
    });

    it('should not subscribe when the first call throws', async () => {
      const store = createStore(reducer, { count: 0 });
      const listener = vi.fn(() => {
        throw new Error('render failed');
      });
      expect(() => store.select((state) => state.count, listener)).toThrow('render failed');

      store.dispatch({ type: 'INCREMENT' });
      await Promise.resolve();
      expect(listener).toHaveBeenCalledOnce();
    });
  });
});
