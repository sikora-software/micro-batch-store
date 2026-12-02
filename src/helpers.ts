import type { Selector } from './types';

type Flatten<T> = { [K in keyof T]: T[K] } & {};

export type ActionCreator<TType extends string, TArgs extends unknown[], TAction extends { type: TType }> = ((
  ...args: TArgs
) => TAction) & {
  readonly type: TType;
  readonly match: <TCandidate extends { type: string }>(action: TCandidate) => action is TCandidate & TAction;
};

export type ActionOf<TCreators extends Record<string, (...args: never[]) => unknown>> = ReturnType<
  TCreators[keyof TCreators]
>;

export function createAction<TType extends string>(type: TType): ActionCreator<TType, [], { type: TType }>;
export function createAction<TType extends string, TArgs extends unknown[], TFields extends object>(
  type: TType,
  prepare: (...args: TArgs) => TFields,
): ActionCreator<TType, TArgs, Flatten<{ type: TType } & TFields>>;
export function createAction(type: string, prepare?: (...args: never[]) => object): unknown {
  const create = (...args: never[]) => ({ ...prepare?.(...args), type });
  return Object.assign(create, { type, match: (action: { type: string }) => action.type === type });
}

export const createPropSelector =
  <TState>() =>
  <TKey extends keyof TState>(key: TKey): Selector<TState, TState[TKey]> =>
  (state) =>
    state[key];
