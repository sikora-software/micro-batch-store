---
'micro-batch-store': minor
---

Added the optional `micro-batch-store/helpers` entry point with `createAction()` (flat action creators with `.type` and a `.match()` type guard), the `ActionOf` type that derives an action union from a set of creators, and `prop<State>()(key)` property selectors. The main entry point is unchanged, so apps that do not import helpers pay nothing.
