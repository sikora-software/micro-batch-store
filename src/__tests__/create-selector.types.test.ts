import { describe, expectTypeOf, it } from 'vitest';

import { createSelector } from '../create-selector';
import { createStore } from '../create-store';
import type { Selector } from '../types';

describe('createSelector types', () => {
  type State = { count: number; label: string; items: string[] };
  const selectCount = (state: State) => state.count;
  const selectLabel = (state: State) => state.label;

  it('infers the state, the input values and the result', () => {
    const selectSummary = createSelector([selectCount, selectLabel], (count, label) => {
      expectTypeOf(count).toEqualTypeOf<number>();
      expectTypeOf(label).toEqualTypeOf<string>();
      return { count, label };
    });

    expectTypeOf(selectSummary).toEqualTypeOf<Selector<State, { count: number; label: string }>>();
  });

  it('composes with other memoized selectors', () => {
    const selectDoubled = createSelector([selectCount], (count) => count * 2);
    const selectText = createSelector([selectDoubled, selectLabel], (doubled, label) => `${label}:${doubled}`);

    expectTypeOf(selectText).toEqualTypeOf<Selector<State, string>>();
  });

  it('requires a state that satisfies every input selector', () => {
    const selectA = (state: { a: number }) => state.a;
    const selectB = (state: { b: string }) => state.b;
    const selectAB = createSelector([selectA, selectB], (a, b) => `${b}${a}`);

    expectTypeOf(selectAB).parameter(0).toEqualTypeOf<{ a: number } & { b: string }>();

    selectAB({ a: 1, b: 'x' });
    // @ts-expect-error the second input selector needs `b`
    selectAB({ a: 1 });
    // @ts-expect-error the first input selector needs `a`
    selectAB({ b: 'x' });
  });

  it('rejects a result function that does not match the input values', () => {
    // @ts-expect-error count is a number, not a string
    createSelector([selectCount], (count: string) => count);
    // @ts-expect-error the result function takes one value per input selector
    createSelector([selectCount], (count, label) => [count, label]);
  });

  it('infers the listener value type when used with store.select', () => {
    const store = createStore((state: State) => state, { count: 0, label: '', items: [] });
    const selectSummary = createSelector([selectCount, selectLabel], (count, label) => ({ count, label }));

    store.select(selectSummary, (value, previousValue) => {
      expectTypeOf(value).toEqualTypeOf<{ count: number; label: string }>();
      expectTypeOf(previousValue).toEqualTypeOf<{ count: number; label: string } | undefined>();
    });
  });

  it('allows an undefined previous value in select but not in selectChanges', () => {
    const store = createStore((state: State) => state, { count: 0, label: '', items: [] });

    store.select(selectCount, (_value, previous) => expectTypeOf(previous).toEqualTypeOf<number | undefined>());
    store.selectChanges(selectCount, (_value, previous) => expectTypeOf(previous).toEqualTypeOf<number>());
    store.selectChanges(selectCount, (_value: number, _previous: number) => undefined);
    // @ts-expect-error a select listener must accept an undefined previous value
    store.select(selectCount, (_value: number, _previous: number) => undefined);
  });
});
