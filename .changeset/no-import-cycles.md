---
"@mark1russell7/geo": patch
---

Break the import cycle of `projection.ts`, `conformal.ts` and `state-plane.ts`. The types `PlanePoint`, `ProjectionScale` and `Projection` move to the leaf module `projection-types.ts`. `projection.ts` exports the same names again, so the public API does not change.
