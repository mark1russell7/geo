# Changelog

## 0.5.34

### Patch Changes

- 3ad7473: `distanceBetweenGeometriesKm` and `distanceBetweenGeometriesMeters` use an index of the edges, a tree of boxes. The time grows as n log n for two areas with n vertices each, and not as n x n. The index does not change a result.
  
  In rare cases, the last bit of a distance to a geometry with many edges can be different from the versions before this one. This applies to `distanceToGeometryKm` and `distanceToGeometryMeters` too. The value no longer depends on the order of the edges.

## 0.5.33

### Patch Changes

- Release the files that the current dependencies build. The shipped files differed from npm at the same version, and no code of the package changed (a dependency or tool update).

## 0.5.32

### Patch Changes

- 292edb3: The declarations of the build mark each exported name with `export`, because the new version of the build tool prints them so. The API is the same.

## 0.5.31

### Patch Changes

- c6b1223: The doc comments give a text for each parameter and for each field of the results. A tool that reads the types can show
  this text. The values and the types do not change.

## 0.5.30

### Patch Changes

- 6d32c77: Fix the scale of `azimuthalEquidistant` near its center. At a point less than 1e-9 degrees from the center, the scale was not stable: the minimum was less than 1, and the maximum was wrong by up to 1e-5. For a geodesic of less than 1e-4 of the equatorial radius (approximately 640 m), `scale` now uses the series `1 + K s^2 / 6` with the Gauss curvature `K`, so the scale is 1 at the center.

## 0.5.29

### Patch Changes

- 3f7cd10: Add `usStateBox`, `usStatesNear` and `US_STATE_BOX_MARGIN_KM`. `usStateBox` gives the box of a state of the United States, the district or a territory, with a margin of 10 km. `usStatesNear` gives the states whose box is near a point. A program uses it to choose the outlines to get for a point with no codes.

## 0.5.28

### Patch Changes

- ca72002: Add `bboxGrowMeters` and `bboxGrowKm`. Each gives the smallest box that has each point within a great-circle distance of a box. The longitude reach comes from the far latitude of the box. A result that reaches a pole has each longitude, and a result can cross the antimeridian.

## 0.5.27

### Patch Changes

- fb997df: Break the import cycle of `projection.ts`, `conformal.ts` and `state-plane.ts`. The types `PlanePoint`, `ProjectionScale` and `Projection` move to the leaf module `projection-types.ts`. `projection.ts` exports the same names again, so the public API does not change.

## 0.5.26

### Patch Changes

- 3c84557: An automated dependency update changes the shipped files, so this PATCH ships them.
- 0ac9d91: The terrain and the path of the sun: new functions.
  
  - `sunPath(latitudeDeg, declinationDeg, options?)` gives the altitude and the azimuth of the sun at each step of the solar time on a day.
  - `planeFit(points)` gives the plane of least squares through points with a height. `slopeAspect(plane, options?)` gives its slope and its aspect.
  - `compassPoint(azimuthDeg)` gives the nearest of the 8 points of the compass (`COMPASS_POINTS`).
  - `beamRatio(plane, steps)` gives the direct sun on a tilted plane divided by the direct sun on a horizontal plane.
  - `horizonAngle` and `horizonAt` give the horizon of a ray over a profile of heights. `horizonShade` gives the share of the direct sun that a horizon blocks.
  - The new error code `horizon` refuses a horizon with no angle, or a point of a ray at a distance of 0 or less.
  - PATCH: before 1.0.0, a feature raises PATCH. The change adds functions, and it changes no function.

## 0.5.25

- The new option `cover` of `lineOfSight` and `viewshed` is a second grid on the axes of the grid. It gives the height of trees or buildings above the ground.
- The cover adds to the ground at each sample between the eye and the target. The eye and the target stay at their heights above the ground.
- A sample with no cover value gives `unknown`. A cover with other axes gives the code `geojson-member`.
- PATCH: before 1.0.0, a feature raises PATCH. The new option is optional, and with no cover each result stays the same.

## 0.5.24

- `lineOfSight(grid, eye, target, options?)` gives `visible`, `hidden` or `unknown` for the line from an eye to a target over a grid of heights. The grid is a `ValueGrid`.
- `viewshed(grid, eyes, targets, options?)` gives the sight of each target from a set of eyes, with the counts and the visible share.
- The options set the heights of the eye and of the target, and a value of no data. They also set the curve of the Earth and its refraction (`DEFAULT_REFRACTION`, 0.13).
- A missing height on the path gives `unknown`, not `visible`. The README gives the rules.
- PATCH: before 1.0.0, a feature raises PATCH. The change adds functions, and it changes no function.

## 0.5.23

- `groupsWithinKm(points, km, radiusKm?)` puts points in groups. Two points are in one group when a chain of points joins them, with a great-circle distance of `km` or less at each step.
- The groups do not depend on the order of the points. The function uses the components of `@mark1russell7/collections`, a new dependency.
- A distance less than 0 gives the code `tolerance`.
- PATCH: before 1.0.0, a feature raises PATCH.

## 0.5.22

- The new entry `@mark1russell7/geo/fips` has the FIPS 10-4 country codes (267), each with its ISO 3166-1 code. GDELT names a country by this code.
- `countryOfFips` and `fipsOfCountry` are the crosswalk between the two systems. `AU` is Austria in FIPS 10-4 and Australia in ISO 3166-1.
- Each row has the rule that gave its country: the table of GeoNames, an ISO 3166-2 code of Wikidata or a country of Wikidata. `FIPS_SOURCES` gives the two sources and their licenses (CC BY 4.0 and CC0). The script `scripts/fips.ts` writes the data.
- PATCH: before 1.0.0, a feature raises PATCH. The other entries do not change.

## 0.5.21

- The new entry `@mark1russell7/geo/admin1` has the first-level divisions of each country from GeoNames (3,865), with the ISO 3166-2 code of 3,364 of them from Wikidata.
- `admin1OfGeonameId` and `admin1OfIso3166` are the crosswalk between the two codes. A source that names a region by its GeoNames id thus matches a place that has an ISO 3166-2 code.
- `ADMIN1_SOURCES` gives the two sources, their licenses (CC BY 4.0 and CC0) and the date of the read. The script `scripts/admin1.ts` writes the data from the two files.
- PATCH: before 1.0.0, a feature raises PATCH. The root entry does not change.

## 0.5.20

An automated dependency update changes the shipped files, so this PATCH ships them.

## 0.5.19

- The steps of `simplifyRegionsSteps` count the work of the tests of the topology: each pair of edges in a cell of the grid, and each position of a lobe in each test of a kept position.
- A step ends inside a large cell or a long lobe. Before this change, one dense cell or one long lobe made one step of some seconds.
- PATCH: a fix. The results do not change.

## 0.5.18

- `simplifyRegionsSteps(regions, toleranceKm, radiusKm?)` gives the steps of `simplifyRegions` as a generator, with the same result. Each step does approximately `SIMPLIFY_STEP_WORK` of work.
- A server gives its event loop a turn between two steps. Thus a large map does not stop the answers to its probes.
- `simplifyRegions` and `regionSimplifier` do the same steps to the end. Thus the two forms have one code path. The bench of `simplifyRegions` holds the speed.
- PATCH: new exports before 1.0.0. The change adds functions, and it changes no result.

## 0.5.17

- The entry `@mark1russell7/geo/projection` has two conformal projections on an ellipsoid, from a definition as data: `transverseMercator` and `lambertConformalConic` (EPSG method 9802). `conformalProjection` gives the projection of each kind.
- `STATE_PLANE_ZONES` has the zones of SPCS 83 of New York, Vermont, New Hampshire and Maine. `fromStatePlane` and `toStatePlane` change a point of a zone in metres or feet to NAD83, and back.
- The new exports are `GRS80`, `PLANE_UNIT_METERS`, `statePlaneZone` and `statePlaneProjection`, with the types of the definitions, the zones and the units. The new error code is `projection`.
- PATCH: new exports before 1.0.0. The change adds functions, and it changes no function.

## 0.5.16

- The new entry `@mark1russell7/geo/shapefile` reads shapefiles: `readShpHeader`, `shpRecordBytes`, `readShpRecord`, `shapeGeometry`, `readDbfHeader`, `dbfRecordOffset` and `readDbfRecord`.
- Each function reads bytes and does no I/O. A caller reads a large file in chunks, and it reads only the dbf records of the shapes that it keeps.
- The readers take the Z and M variants of each shape type, and keep x and y. The new error code is `shapefile`.
- PATCH: a new entry before 1.0.0. The change adds functions, and it changes no function.

## 0.5.15

- `gridRegion(grid, level, options?)` gives the region of a regular grid of values where each value is at the level or more, as a polygon. An example is the area of a level of the shaking on the intensity grid of an earthquake.
- The grid is an axis of CoverageJSON for each of longitude and latitude, and the values row by row. A point with no value is not in the region. The region stops at the edge of the grid.
- The option `toleranceKm` simplifies the rings. The simplification keeps each position on the edge of the grid.
- `bufferKm` and `gridRegion` use one tracer of marching squares, in the internal module `contour.ts`. The buffer does not change.
- The new types are `GridAxis`, `GridRegionOptions` and `ValueGrid`.
- PATCH: a new export before 1.0.0. The change adds a function, and it changes no function.

## 0.5.12

- `lengthNearLines(line, others, withinMeters, options?)` gives the length of the parts of a line within a distance of other lines, and the parts as distances along the line. For example, the frontage of a parcel along the roads, or the length of a path along a river.
- The near set of a segment of another line is a capsule (a rectangle and two disks). A segment of the line crosses each capsule on one interval, from a closed form. Thus the measure has no step size and no sampling error on its plane.
- The new types are `LengthNearLines` and `LinePart`. A negative distance gives the code `tolerance`.
- PATCH: new exports before 1.0.0. The change adds a function, and it changes no function.

## 0.5.11

- `simplifyLines(lines, toleranceKm, radiusKm?)` simplifies lines with the method of Douglas and Peucker. Each line keeps its ends and each position that it shares with a line. A map at a small scale draws its roads with fewer positions.

## 0.5.10

- A comment in `line.ts` gives the reason and the end of its planar steps, a copy of three functions of layout-contract. The API does not change.

## 0.5.9

- `routeSteps(graph, edges, options?)` gives the steps of a route for a route on paper. Each leg has `turn`, `bearingChange`, `name`, `ref`, `meters`, `startIndex` and `endIndex`. The last step is `arrive`, with 0 metres.
- Consecutive edges with the same road name make one leg. The default name is the tag `name`, then `ref`, then an empty name. `nameOf(feature, index)` gives a different name. The option `features` gives the features of the graph.
- The turn comes from the change of the bearing from the last segment of the leg before to the first segment of the leg, from `initialBearing`. `TURN_DEGREES` holds the limits: straight below 20 degrees, slight below 60, normal below 120, sharp below 170, and a U-turn from 170.
- A change of name with no real turn gives a new leg with the turn `straight`.
- `minLegMeters` (default 0, off) joins a short leg to its two neighbors when they have the same name.
- The new types are `RouteStep`, `RouteStepsOptions`, `RouteTurn` and `TurnDegrees`. The codes of `GeoErrorCode` do not change. `routeSteps` uses `route`, `tolerance` and `geojson-member`.
- PATCH: new exports before 1.0.0. The change adds a function, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.5.8

- `roadGraph(features, { mode, tags?, vertexKey? })` makes a road graph from GeoJSON lines, for example the ways of OpenStreetMap. A node is a shared position or an end of a way. Each directed edge has its length in metres and its line.
- `wayAccess(tags, mode)` gives the directions of a way. The tables `WALK` and `DRIVE` hold the `highway` values, the access tags and the oneway tags. A caller can give its own `TravelMode`.
- `nearestNode(graph, point)` gives the nearest node. `snapToRoad(graph, point, options?)` gives the nearest node or cuts the nearest edge, and gives a new graph.
- `routeLine(graph, edges)` gives the GeoJSON line of a route and its length.
- The edges have `from`, `to` and `weight`, the shape of `shortestPath` of `@mark1russell7/collections/graph`. The package does not import it.
- `GeoErrorCode` gets the codes `travel-mode` and `route`.
- PATCH: new exports before 1.0.0. The change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.5.5

- `joinLines(lines)` joins lines with a common end into longer lines, for example the parts of one street. The first input line of each result keeps its direction.
- `lineReference(line, options?)` puts a line on a plane in metres one time. It gives `lengthMeters`, `nearest(point)` and `pointAt(alongMeters, offsetMeters?)`.
- `nearestOnLine(line, point, options?)` gives the nearest point of a line to a point: the distance, the distance along the line and the side (1 left, -1 right, 0 on the line). The side is exact on the plane, from `orient2dSign` of `@mark1russell7/predicates`.
- `pointAlongLine(line, alongMeters, offsetMeters?, options?)` gives the point at a distance along a line, moved by an offset to the left or to the right.
- The default plane is `azimuthalEquidistant` of the entry `/projection` at the first position of the line. `LineOptions` sets a different `projection`.
- The new types are `LineOptions`, `LineReference`, `LineSide` and `NearestOnLine`. The codes of `GeoErrorCode` do not change.
- PATCH: new exports before 1.0.0. The change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.5.4

- The new entry `@mark1russell7/geo/projection` has map projections: `WEB_MERCATOR` (EPSG:3857) and `azimuthalEquidistant(center, ellipsoid?)`, for the area around a center.
- Each `Projection` has `toPlane`, `fromPlane` and `scale`. The plane is in metres, with x to the east and y to the north. `scale` gives the largest and the smallest scale factors at a point, for a scale bar.
- The distance and the bearing from the center of `azimuthalEquidistant` are exact, from `geodesicInverse`. Its scale across a geodesic comes from the reduced length of the geodesic.
- A latitude out of the range of Web Mercator gives the code `latitude-range`. The codes of `GeoErrorCode` do not change.
- The root entry does not change.
- PATCH: a new entry before 1.0.0. The change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.5.3

- Fix: `simplifyRegions` and `regionSimplifier` give the same output as the search of each position, also near a pole. Since 0.3.2, the search of a span skips each position whose bound is less than the best angle.
- Before, the bound of a position very near a pole was able to be less than its angle. So the search was able to skip a position with an angle that was larger than the best angle.
- The fix: the bound is the larger of the box bound and the probe value of the edge. The measure of the angle uses these two values. So the bound is not less than the angle, also in floating point.
- A property test of CI found this fault with a viewer at the south pole. A new test keeps that case.
- PATCH: a bug fix with no change of the public API. Thus the version is a PATCH change.

## 0.5.2

- `bboxCenter` gives the middle of a box: the middle of its latitudes, and the middle of its arc of longitudes. For a box that crosses the antimeridian, the middle is on the arc across the antimeridian.
- The closed box has the result, also when the width of the box is one rounding step.
- The middle is a place for a label of a region, or for the first view of a map. It is not the centroid of a shape.
- PATCH: a new export before 1.0.0. This change adds one function, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.5.1

- `bufferKm` and `bufferMeters` are faster, with the same guarantee. Each point at a distance of `distance - tolerance` or less is in the result. Each point at `distance + tolerance` or more is not.
- The cells are larger. The diameter of a cell is 5/8 of the tolerance or less, from the haversine formula. Before, the side of a cell was 1/4 of the tolerance.
- The search of the nearest point of an edge stops when its result is within 1/16 of the tolerance. The center of a block of cells gives its value to a corner of the grid.
- A buffer uses approximately 9 cells for each tolerance of the length of its boundary. Before, it used approximately 16. On the cases of the bench, the trigonometric operations decrease 2.1 to 2.9 times.
- The positions of a result can change. The guarantee does not change.
- PATCH: faster functions, with no change of the API. Thus the version is a PATCH change.

## 0.5.0

- `toUnitVector` gives a point as a vector with the length 1, on the axes of ECEF. `fromUnitVector` gives the point in the direction of a vector. The new type is `UnitVector`.
- `intermediatePoint` gives the point at a part of the way along the great circle between two points.
- `densify` gives a copy of a geometry with more positions on its edges. No part of an edge is longer than a step in degrees. Each new position is on the straight line in longitude and latitude of its edge.
- `MAX_DENSIFY_POSITIONS` is the limit of the new positions of one call of `densify` (1,000,000).
- These functions are for a drawing on a globe: `densify` makes the edges short, and `toUnitVector` puts each position on the sphere. The README gives the rules.
- The new error code `vector` refuses a vector with the length 0. The new error code `step` refuses a step of `densify` that is not more than 0, or that adds too many positions.
- Fix: `bboxOfGeoJson` gives the ends of each edge with no rounding. Before, the east of an edge was `west + (east - west)` in floating point. So the box of the line from 1.1 to 6.8 had the east 6.799999999999999, and it did not contain the end of the line.
- Fix: two edges with a common position give two arcs that touch. Before, a gap of one rounding step was possible between them. So the line through the longitudes -180, 0.1 and 180 got a box from 0.1 to 0.09999999999999432, not from -180 to 180.
- `GeoErrorCode` has two new values. A caller with a full `switch` on the codes must add them. Thus the version is a MINOR change (before 1.0.0, a breaking change is a MINOR change).

## 0.4.4

- `bufferKm` and `bufferMeters` give the buffer of a GeoJSON geometry. The buffer is the area within a distance of the geometry, as a GeoJSON Polygon or MultiPolygon. Each point at a distance of `distance - tolerance` or less is in the result, and each point at `distance + tolerance` or more is not. The README gives the rules.
- `BufferOptions` has the options `tolerance` and `maxCells`. `DEFAULT_MAX_BUFFER_CELLS` is the default limit of the cells (1,000,000).
- The error codes `tolerance`, `max-cells`, `too-many-cells` and `radius` also refuse incorrect options of a buffer.
- PATCH: new exports before 1.0.0. This change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.4.3

- `distanceBetweenGeometriesKm` and `distanceBetweenGeometriesMeters` give the great-circle distance between the nearest points of two GeoJSON geometries. The distance is 0 when the geometries have a common point. The README gives the rules.
- This change adds two functions, and it does not change the existing API. Before 1.0.0, a new function is a PATCH change. Thus the version is a PATCH change.

## 0.4.2

- `geodesicInverse` gives the length of the shortest geodesic between two points on an ellipsoid, and its bearings at the two points. `geodesicDirect` gives the point at a distance along a geodesic on an initial bearing.
- `WGS84` is the ellipsoid of WGS84, and the default of the two functions. The new types are `Ellipsoid`, `GeodesicInverse` and `GeodesicDirect`.
- The functions use the method of Karney (2013). The code is a port of GeographicLib 2.2.0 for JavaScript, with the MIT license. On WGS84, the tests hold a limit of 1e-6 m for a distance and 1e-9 degrees for a bearing or a position.
- The error code `radius` also refuses an ellipsoid with an equatorial radius or a polar radius that is not more than 0.
- PATCH: new exports before 1.0.0. This change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.4.1

- `pointLocator(polygon)` examines a polygon one time, and gives a function that locates each point. For each point, it gives the result of `locatePoint`.
- The locator puts the edges of each part in bands of latitude. A point examines only the edges of its band, with the exact test `rayEdge` of `@mark1russell7/predicates` 0.1.5.
- This change adds an export, and it does not change the old API. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.4.0

- `circleKm` and `circleMeters` give a circle on the Earth as a GeoJSON Polygon or MultiPolygon, for a map. A circle across the antimeridian is cut there. A circle around a pole has an edge along the pole. The README gives the rules.
- The option `vertices` sets the number of the vertices. The default is `DEFAULT_CIRCLE_VERTICES` (64), and the limit is `MAX_CIRCLE_VERTICES` (65,536).
- The new error code `vertices` refuses a number of vertices that is not an integer from 3 to `MAX_CIRCLE_VERTICES`.
- `GeoErrorCode` has a new value. A caller with a full `switch` on the codes must add it. Thus the version is a MINOR change (before 1.0.0, a breaking change is a MINOR change).

## 0.3.2

- `simplifyRegions` and `regionSimplifier` give the same output as 0.3.1, approximately 17 times faster. In CI, 552 regions with 325,000 positions take 205 to 275 ms. Version 0.3.1 takes 3.7 to 4.6 s.
- This change is a speed fix, and it does not change the public API. Thus the version is a PATCH change.

## 0.3.1

- The point-in-polygon and overlap tests move a point across the antimeridian with no rounding. They use the exact predicates of `@mark1russell7/predicates` 0.1.4. The limit of 1e-12 degrees on the exact results at the antimeridian goes.
- This change is a fix, and it does not change the public API. Thus the version is a PATCH change.

## 0.3.0

- `simplifyRegions` and `regionSimplifier` simplify Polygons and MultiPolygons that share borders, for a map. A shared border stays shared, so no gap and no overlap opens. The README gives the rules.
- The type `Region` is a `Polygon` or a `MultiPolygon`.
- The new error code `tolerance` refuses a tolerance less than 0.
- `distanceToGeometryKm` gives the same distance to an edge in each of its two directions. Before, the last digits could change with the direction.
- `GeoErrorCode` has a new value. A caller with a full `switch` on the codes must add it. Thus the version is a MINOR change (before 1.0.0, a breaking change is a MINOR change).

## 0.2.1

- `distanceToGeometryKm` and `distanceToGeometryMeters` give the great-circle distance from a point to the nearest point of a GeoJSON geometry. The distance to a polygon is 0 when `locatePoint` does not give `outside`. The distance is 0 only when the point is on the geometry. The README gives the rules.
- This change adds functions, and it changes no function. Thus the version is a PATCH change (before 1.0.0, a new feature is a PATCH change).

## 0.2.0

- The polygon tests refuse a position with a longitude out of -540 to 540, with the error `longitude-range`. Before, a polygon with a very large longitude, for example 1e12, made `locatePoint`, `polygonsIntersect` and `polygonIntersectsBBox` run for a very long time. The new constant `MAX_GEOMETRY_LONGITUDE` gives the limit.
- This change refuses an input that 0.1.0 accepted. Thus the version is a MINOR change.

## 0.1.0

The first version.

- Points on WGS84: `latLon`, `parseLatLon`, `normalizeLon`, `toPosition` and `fromPosition`.
- The great-circle distance with the mean radius of the IUGG (6371.0088 km), the initial bearing and the destination.
- Bounding boxes that can cross the antimeridian: `bboxOfPoints`, `bboxOfGeoJson`, `bboxContains` and `bboxIntersects`.
- Point-in-polygon and overlap tests for Polygon and MultiPolygon, with holes, on the straight edges of RFC 7946. They use exact predicates. The README gives the limits of the exact results at the antimeridian.
- The winding of rings and the right-hand rule: `ringWinding`, `followsRightHandRule` and `rewind`.
- Geohashes: encode, decode, the neighbors of a cell and the cover of a box.
- The GeoJSON types of RFC 7946, and `parseGeoJson` and `parseGeometry`, which give a typed `Result`.
