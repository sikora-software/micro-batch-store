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

export type Props<TProps extends object> = { readonly _props?: TProps };

type PropsArgs<TProps extends object> = Partial<TProps> extends TProps ? [props?: TProps] : [props: TProps];

export const props = <TProps extends object & { type?: never }>(): Props<TProps> => undefined as never;

export function createAction<TType extends string>(type: TType): ActionCreator<TType, [], { type: TType }>;
export function createAction<TType extends string, TProps extends object>(
  type: TType,
  config: Props<TProps>,
): ActionCreator<TType, PropsArgs<TProps>, Flatten<{ type: TType } & TProps>>;
export function createAction(type: string): unknown {
  const create = (fields?: object) => ({ ...fields, type });
  return Object.assign(create, { type, match: (action: { type: string }) => action.type === type });
}

export const createPropSelector =
  <TState>() =>
  <TKey extends keyof TState>(key: TKey): Selector<TState, TState[TKey]> =>
  (state) =>
    state[key];
