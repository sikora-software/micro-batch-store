import { describe, expect, it, vi } from 'vitest';

import { createStore } from '../create-store';
import { flush } from '../test';
import type { Reducer } from '../types';

describe('flush', () => {
  type State = { count: number };
  const reducer: Reducer<State, 'INCREMENT'> = (state) => ({ count: state.count + 1 });

  it('resolves after subscribers were notified for the dispatched batch', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch('INCREMENT');
    store.dispatch('INCREMENT');
    expect(listener).not.toHaveBeenCalled();
    await flush();

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith({ count: 2 }, { count: 0 });
  });

  it('resolves after selections were notified, including actions dispatched by effects', async () => {
    const store = createStore(reducer, { count: 0 });
    const listener = vi.fn();
    store.addEffect((_action, state, _previous, { dispatch }) => {
      if (state.count < 3) dispatch('INCREMENT');
    });
    store.selectChanges((state) => state.count, listener);

    store.dispatch('INCREMENT');
    await flush();

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(3, 0);
  });

  it('resolves immediately when nothing is pending', async () => {
    await expect(flush()).resolves.toBeUndefined();
  });
});
