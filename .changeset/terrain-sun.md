---
"@mark1russell7/geo": patch
---

The terrain and the path of the sun: new functions.

- `sunPath(latitudeDeg, declinationDeg, options?)` gives the altitude and the azimuth of the sun at each step of the solar time on a day.
- `planeFit(points)` gives the plane of least squares through points with a height. `slopeAspect(plane, options?)` gives its slope and its aspect.
- `compassPoint(azimuthDeg)` gives the nearest of the 8 points of the compass (`COMPASS_POINTS`).
- `beamRatio(plane, steps)` gives the direct sun on a tilted plane divided by the direct sun on a horizontal plane.
- `horizonAngle` and `horizonAt` give the horizon of a ray over a profile of heights. `horizonShade` gives the share of the direct sun that a horizon blocks.
- The new error code `horizon` refuses a horizon with no angle, or a point of a ray at a distance of 0 or less.
- PATCH: before 1.0.0, a feature raises PATCH. The change adds functions, and it changes no function.
