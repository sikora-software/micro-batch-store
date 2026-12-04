import { describe, expect, expectTypeOf, it } from 'vitest';

import { createStore } from '../create-store';
import { type ActionOf, createAction, createPropSelector, props } from '../helpers';
import type { Reducer } from '../types';

describe('createAction', () => {
  it('creates a type-only action', () => {
    const reset = createAction('RESET');

    expect(reset()).toStrictEqual({ type: 'RESET' });
    expect(reset.type).toBe('RESET');
  });

  it('takes one object with props<T>() and spreads it into a flat action', () => {
    const addUser = createAction('[User] Add user', props<{ name: string; age: number }>());

    expect(addUser({ name: 'Ada', age: 36 })).toStrictEqual({ type: '[User] Add user', name: 'Ada', age: 36 });
    expect(addUser.type).toBe('[User] Add user');
  });

  it('keeps optional props absent when the caller leaves them out', () => {
    const setGenerator = createAction('SET_GENERATOR', props<{ engine: string; mode?: string; origin?: 'history' }>());

    expect(setGenerator({ engine: 'tonal' })).toStrictEqual({ type: 'SET_GENERATOR', engine: 'tonal' });
    expect(setGenerator({ engine: 'tonal', origin: 'history' })).toStrictEqual({
      type: 'SET_GENERATOR',
      engine: 'tonal',
      origin: 'history',
    });
  });

  it('never lets props override the action type', () => {
    const sneaky = createAction('REAL', props<{ value: number }>());

    expect(sneaky({ value: 1, type: 'FAKE' } as { value: number }).type).toBe('REAL');
  });

  it('does not keep a reference to the props object', () => {
    const add = createAction('ADD', props<{ amount: number }>());
    const input = { amount: 1 };

    const action = add(input);
    input.amount = 99;

    expect(action).toStrictEqual({ type: 'ADD', amount: 1 });
  });

  it('matches only its own actions', () => {
    const increment = createAction('INCREMENT');
    const add = createAction('ADD', props<{ amount: number }>());

    expect(increment.match(increment())).toBe(true);
    expect(increment.match(add({ amount: 1 }))).toBe(false);
    expect(add.match({ type: 'ADD', amount: 5 })).toBe(true);
  });

  it('works end to end with a reducer, an effect and ActionOf', () => {
    const actions = {
      increment: createAction('INCREMENT'),
      add: createAction('ADD', props<{ amount: number }>()),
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
      if (actions.increment.match(action)) dispatch(actions.add({ amount: 10 }));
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
  type User = { id: number; name: string };

  it('infers a flat action and one object argument from props<T>()', () => {
    const reset = createAction('RESET');
    const addUser = createAction('[User] Add user', props<{ user: User }>());
    const setGenerator = createAction('SET_GENERATOR', props<{ engine: string; mode?: string }>());
    const refresh = createAction('REFRESH', props<{ force?: boolean }>());

    expectTypeOf(reset).returns.toEqualTypeOf<{ type: 'RESET' }>();
    expectTypeOf(reset).parameters.toEqualTypeOf<[]>();
    expectTypeOf(addUser).returns.toEqualTypeOf<{ type: '[User] Add user'; user: User }>();
    expectTypeOf(addUser).parameters.toEqualTypeOf<[props: { user: User }]>();
    expectTypeOf(setGenerator).returns.toEqualTypeOf<{ type: 'SET_GENERATOR'; engine: string; mode?: string }>();
    expectTypeOf(refresh).parameters.toEqualTypeOf<[props?: { force?: boolean }]>();
    expectTypeOf(addUser.type).toEqualTypeOf<'[User] Add user'>();

    refresh();
    // @ts-expect-error the type-only creator takes no arguments
    reset('x');
    // @ts-expect-error the user prop is required
    addUser({});
    // @ts-expect-error user must be a User
    addUser({ user: 'Ada' });
    // @ts-expect-error unknown props are rejected
    addUser({ user: { id: 1, name: 'Ada' }, extra: true });
    // @ts-expect-error a creator with required props needs an argument
    addUser();
  });

  it('rejects a props type that declares its own type field', () => {
    // @ts-expect-error type is reserved for the action type
    props<{ type: string }>();
    props<{ kind: string }>();
  });

  it('derives the action union with ActionOf and narrows it with match', () => {
    const actions = {
      reset: createAction('RESET'),
      add: createAction('ADD', props<{ amount: number }>()),
    };
    type Action = ActionOf<typeof actions>;

    expectTypeOf<Action>().toEqualTypeOf<{ type: 'RESET' } | { type: 'ADD'; amount: number }>();

    const narrow = (action: Action) => {
      if (actions.add.match(action)) {
        expectTypeOf(action).toEqualTypeOf<{ type: 'ADD'; amount: number }>();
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
