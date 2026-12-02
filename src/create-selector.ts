import type { Selector } from './types';

type InputSelector = Selector<never, unknown>;
type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer I) => void
  ? I
  : never;
type SelectorState<TSelectors extends readonly InputSelector[]> = UnionToIntersection<
  Parameters<TSelectors[number]>[0]
>;
type SelectorValues<TSelectors extends readonly InputSelector[]> = {
  [Index in keyof TSelectors]: ReturnType<TSelectors[Index]>;
};

export const createSelector = <const TSelectors extends readonly InputSelector[], TResult>(
  inputSelectors: TSelectors,
  resultFunction: (...inputs: SelectorValues<TSelectors>) => TResult,
): Selector<SelectorState<TSelectors>, TResult> => {
  let previousInputs: readonly unknown[] | null = null;
  let previousResult!: TResult;

  return (state: SelectorState<TSelectors>): TResult => {
    const inputs = inputSelectors.map((selector) => selector(state as never));
    const hasSameInputs =
      previousInputs !== null &&
      inputs.length === previousInputs.length &&
      inputs.every((input, index) => Object.is(input, previousInputs?.[index]));

    if (hasSameInputs) return previousResult;

    const result = resultFunction(...(inputs as SelectorValues<TSelectors>));
    previousInputs = inputs;
    previousResult = result;
    return result;
  };
};
