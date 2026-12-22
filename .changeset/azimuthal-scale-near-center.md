---
"@mark1russell7/geo": patch
---

Fix the scale of `azimuthalEquidistant` near its center. At a point less than 1e-9 degrees from the center, the scale was not stable: the minimum was less than 1, and the maximum was wrong by up to 1e-5. For a geodesic of less than 1e-4 of the equatorial radius (approximately 640 m), `scale` now uses the series `1 + K s^2 / 6` with the Gauss curvature `K`, so the scale is 1 at the center.
