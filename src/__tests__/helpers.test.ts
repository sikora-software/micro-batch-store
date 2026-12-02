import { describe, expect, expectTypeOf, it } from 'vitest';

import { createStore } from '../create-store';
import { type ActionOf, createAction, createPropSelector } from '../helpers';
import type { Reducer } from '../types';

describe('createAction', () => {
  it('creates a type-only action without a prepare callback', () => {
    const reset = createAction('RESET');

    expect(reset()).toEqual({ type: 'RESET' });
    expect(reset.type).toBe('RESET');
  });

  it('spreads the fields returned by prepare into a flat action', () => {
    const setTheme = createAction('SET_THEME', (theme: 'light' | 'dark') => ({ theme }));

    expect(setTheme('dark')).toEqual({ type: 'SET_THEME', theme: 'dark' });
  });

  it('forwards every argument to prepare, including optional ones', () => {
    const setColor = createAction('SET_COLOR', (color: string, origin?: 'history') => ({
      color,
      ...(origin ? { origin } : {}),
    }));

    expect(setColor('red')).toEqual({ type: 'SET_COLOR', color: 'red' });
    expect(setColor('red', 'history')).toEqual({ type: 'SET_COLOR', color: 'red', origin: 'history' });
  });

  it('never lets prepare override the action type', () => {
    const tricky = createAction('REAL', () => ({ type: 'FAKE' }));

    expect(tricky().type).toBe('REAL');
  });

  it('matches only its own actions', () => {
    const increment = createAction('INCREMENT');
    const add = createAction('ADD', (amount: number) => ({ amount }));

    expect(increment.match(increment())).toBe(true);
    expect(increment.match(add(1))).toBe(false);
    expect(add.match({ type: 'ADD', amount: 5 })).toBe(true);
  });

  it('works end to end with a reducer, an effect and ActionOf', () => {
    const actions = {
      increment: createAction('INCREMENT'),
      add: createAction('ADD', (amount: number) => ({ amount })),
    };
    type Action = ActionOf<typeof actions>;
    type State = { count: number };
    const reducer: Reducer<State, Action> = (state, action) => {
      if (actions.increment.match(action)) return { count: state.count + 1 };
      if (actions.add.match(action)) return { count: state.count + action.amount };
      return state;
    };
    const store = createStore(reducer, { count: 0 });
    store.addEffect((action, _state, _previous, { dispatch }) => {
      if (actions.increment.match(action)) dispatch(actions.add(10));
    });

    store.dispatch(actions.increment());

    expect(store.getState().count).toBe(11);
  });
});

describe('createPropSelector', () => {
  type State = { count: number; label: string };

  it('selects one property', () => {
    const selectCount = createPropSelector<State>()('count');

    expect(selectCount({ count: 3, label: 'x' })).toBe(3);
  });

  it('returns the same reference for object values', () => {
    const items = [1, 2, 3];
    const selectItems = createPropSelector<{ items: number[] }>()('items');

    expect(selectItems({ items })).toBe(items);
  });
});

describe('helpers types', () => {
  type Theme = 'light' | 'dark';

  it('infers action shapes and creator arguments', () => {
    const reset = createAction('RESET');
    const setTheme = createAction('SET_THEME', (theme: Theme) => ({ theme }));
    const setColor = createAction('SET_COLOR', (color: string, origin?: 'history') => ({
      color,
      ...(origin ? { origin } : {}),
    }));

    expectTypeOf(reset).returns.toEqualTypeOf<{ type: 'RESET' }>();
    expectTypeOf(setTheme).returns.toEqualTypeOf<{ type: 'SET_THEME'; theme: Theme }>();
    expectTypeOf(setTheme).parameters.toEqualTypeOf<[theme: Theme]>();
    expectTypeOf(setColor).parameters.toEqualTypeOf<[color: string, origin?: 'history']>();
    expectTypeOf(setTheme.type).toEqualTypeOf<'SET_THEME'>();

    // @ts-expect-error theme must be a Theme
    setTheme('blue');
    // @ts-expect-error the creator without prepare takes no arguments
    reset('x');
  });

  it('derives the action union with ActionOf and narrows it with match', () => {
    const actions = {
      reset: createAction('RESET'),
      setTheme: createAction('SET_THEME', (theme: Theme) => ({ theme })),
    };
    type Action = ActionOf<typeof actions>;

    expectTypeOf<Action>().toEqualTypeOf<{ type: 'RESET' } | { type: 'SET_THEME'; theme: Theme }>();

    const narrow = (action: Action) => {
      if (actions.setTheme.match(action)) {
        expectTypeOf(action).toEqualTypeOf<{ type: 'SET_THEME'; theme: Theme }>();
      } else {
        expectTypeOf(action).toEqualTypeOf<{ type: 'RESET' }>();
      }
    };
    expect(narrow).toBeTypeOf('function');
  });

  it('types property selectors by state and key', () => {
    type State = { count: number; label: string };
    const selectLabel = createPropSelector<State>()('label');

    expectTypeOf(selectLabel).toEqualTypeOf<(state: State) => string>();

    // @ts-expect-error unknown key
    createPropSelector<State>()('missing');
  });
});
