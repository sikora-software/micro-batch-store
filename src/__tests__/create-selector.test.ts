import { describe, expect, it, vi } from 'vitest';

import { createSelector } from '../create-selector';
import { createStore } from '../create-store';
import type { Reducer } from '../types';

describe('createSelector', () => {
  it('recomputes when an input changes and reuses the result otherwise', () => {
    type State = { values: number[]; label: string };
    const resultFunction = vi.fn((values: number[]) => values.filter((value) => value > 1));
    const selectValues = (state: State) => state.values;
    const selectFilteredValues = createSelector([selectValues], resultFunction);
    const values = [1, 2, 3];
    const firstState = { values, label: 'first' };
    const nextState = { values, label: 'second' };

    const firstResult = selectFilteredValues(firstState);
    const secondResult = selectFilteredValues(nextState);

    expect(secondResult).toBe(firstResult);
    expect(resultFunction).toHaveBeenCalledOnce();

    const changedResult = selectFilteredValues({ values: [...values, 4], label: 'second' });
    expect(changedResult).toEqual([2, 3, 4]);
    expect(resultFunction).toHaveBeenCalledTimes(2);
  });

  it('supports selectors with multiple inputs', () => {
    type State = { values: number[]; minimum: number };
    const selectValues = (state: State) => state.values;
    const selectMinimum = (state: State) => state.minimum;
    const selectFiltered = createSelector([selectValues, selectMinimum], (values, minimum) =>
      values.filter((value) => value >= minimum),
    );

    expect(selectFiltered({ values: [1, 2, 3], minimum: 2 })).toEqual([2, 3]);
  });

  it('recomputes when any single input changes', () => {
    type State = { a: number; b: number };
    const resultFunction = vi.fn((a: number, b: number) => a + b);
    const select = createSelector([(s: State) => s.a, (s: State) => s.b], resultFunction);

    expect(select({ a: 1, b: 2 })).toBe(3);
    expect(select({ a: 2, b: 2 })).toBe(4);
    expect(select({ a: 2, b: 5 })).toBe(7);
    expect(resultFunction).toHaveBeenCalledTimes(3);
  });

  it('keeps a one-entry cache: returning to an earlier input recomputes', () => {
    const resultFunction = vi.fn((a: number) => a * 2);
    const select = createSelector([(s: { a: number }) => s.a], resultFunction);

    select({ a: 1 });
    select({ a: 2 });
    select({ a: 1 });

    expect(resultFunction).toHaveBeenCalledTimes(3);
  });

  it('caches an undefined result', () => {
    const resultFunction = vi.fn((): undefined => undefined);
    const select = createSelector([(s: { a: number }) => s.a], resultFunction);

    select({ a: 1 });
    select({ a: 1 });

    expect(resultFunction).toHaveBeenCalledOnce();
  });

  it('does not cache a result when the result function throws', () => {
    let shouldThrow = true;
    const resultFunction = vi.fn((a: number) => {
      if (shouldThrow) throw new Error('boom');
      return a;
    });
    const select = createSelector([(s: { a: number }) => s.a], resultFunction);

    expect(() => select({ a: 1 })).toThrow('boom');
    shouldThrow = false;

    expect(select({ a: 1 })).toBe(1);
    expect(resultFunction).toHaveBeenCalledTimes(2);
  });

  it('does not read the inputs again for the same state object', () => {
    const selectA = vi.fn((s: { a: number }) => s.a);
    const select = createSelector([selectA], (a) => ({ a }));
    const first = { a: 1 };
    const second = { a: 1 };

    const result = select(first);
    expect(select(first)).toBe(result);
    expect(selectA).toHaveBeenCalledTimes(1);

    expect(select(second)).toBe(result);
    expect(select(second)).toBe(result);
    expect(selectA).toHaveBeenCalledTimes(2);
  });

  it('reads the state once per selector when selectors share inputs', () => {
    const readCount = vi.fn((s: { count: number }) => s.count);
    let select = createSelector([readCount], (count) => count);
    for (let level = 0; level < 15; level++) {
      const shared = select;
      const selectNext = createSelector([shared], (value) => value + 1);
      const selectPrevious = createSelector([shared], (value) => value - 1);
      select = createSelector([selectNext, selectPrevious], (next, previous) => (next + previous) / 2);
    }

    expect(select({ count: 7 })).toBe(7);
    expect(readCount).toHaveBeenCalledOnce();
  });

  it('retries the same state object after the result function throws', () => {
    let shouldThrow = false;
    const select = createSelector([(s: { a: number }) => s.a], (a) => {
      if (shouldThrow) throw new Error('boom');
      return a;
    });
    const next = { a: 2 };

    expect(select({ a: 1 })).toBe(1);
    shouldThrow = true;
    expect(() => select(next)).toThrow('boom');
    expect(() => select(next)).toThrow('boom');

    shouldThrow = false;
    expect(select(next)).toBe(2);
  });

  it('works with store.select and notifies only when the derived value changes', async () => {
    const reducer: Reducer<{ n: number; other: number }, 'N' | 'OTHER'> = (state, action) =>
      action === 'N' ? { ...state, n: state.n + 1 } : { ...state, other: state.other + 1 };
    const store = createStore(reducer, { n: 0, other: 0 });
    const listener = vi.fn();
    const selectDoubled = createSelector([(s: { n: number }) => s.n], (n) => ({ doubled: n * 2 }));
    store.selectChanges(selectDoubled, listener);

    store.dispatch('OTHER');
    await Promise.resolve();
    expect(listener).not.toHaveBeenCalled();

    store.dispatch('N');
    await Promise.resolve();
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0]?.[0]).toEqual({ doubled: 2 });
  });
});
