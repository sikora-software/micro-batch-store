---
'micro-batch-store': patch
---

`createSelector()` now types its state as the intersection of all input selectors' state types, so a state missing something one of the input selectors needs is a type error. Before, only the first input selector's state was checked.
