---
"@mark1russell7/geo": patch
---

`distanceBetweenGeometriesKm` and `distanceBetweenGeometriesMeters` use an index of the edges, a tree of boxes. The time grows as n log n for two areas with n vertices each, and not as n x n. The index does not change a result.

In rare cases, the last bit of a distance to a geometry with many edges can be different from the versions before this one. This applies to `distanceToGeometryKm` and `distanceToGeometryMeters` too. The value no longer depends on the order of the edges.
