---
"@mark1russell7/geo": patch
---

Add `bboxGrowMeters` and `bboxGrowKm`. Each gives the smallest box that has each point within a great-circle distance of a box. The longitude reach comes from the far latitude of the box. A result that reaches a pole has each longitude, and a result can cross the antimeridian.
