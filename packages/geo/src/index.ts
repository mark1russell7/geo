/**
 * This package has functions for places on the Earth: points on WGS84, great-circle distances and bearings,
 * and bounding boxes that can cross the antimeridian. It gives geodesics on an ellipsoid as WGS84. It also has
 * point-in-polygon and overlap tests for GeoJSON on exact predicates, and a locator for many points in one polygon.
 * It gives the area of a polygon and the area of the common part of two or more polygons on an ellipsoid.
 *
 * It has geohashes and the types of GeoJSON (RFC 7946). It simplifies regions that share borders, and it gives
 * a circle and the buffer of a geometry as polygons, for maps. It gives the region of a grid of values at a level. The README gives the limits of the exact results.
 *
 * Over a grid of heights, it gives the line of sight between two points and the viewshed of eye points.
 * For a globe, it gives a point as a unit vector, the points along a great circle, and a geometry with short edges.
 * For lines, it joins lines at common ends, and it gives the nearest point of a line and a point along a line.
 * The functions are pure, and each refuses an incorrect input with a `GeoError`.
 *
 * It gives the place of the sun at an instant, and the sunrise and the sunset at a point on a date.
 * It gives the path of the sun over a day. For a terrain, it gives the slope and the aspect of a plane, and the direct sun on that plane.
 * It also gives the horizon of a ray over a profile of heights. It gives the share of the direct sun that a horizon blocks.
 *
 * For roads, it makes a graph of a travel mode from GeoJSON lines, connects a point to it, and gives the line of a route.
 * It also gives the steps of a route: a leg for each road, the turn at its start, and the arrival.
 *
 * It has the states and the territories of the United States, with their FIPS codes, postal codes and names.
 *
 * @packageDocumentation
 */

export { GeoError, type GeoErrorCode } from "./errors.ts";
export {
  DEFAULT_SUN_STEP_MINUTES,
  MIN_SUN_STEP_MINUTES,
  SUNRISE_ALTITUDE_DEG,
  sunDay,
  sunPath,
  sunPosition,
  type SunDay,
  type SunDayOptions,
  type SunPathOptions,
  type SunPosition,
  type SunStep,
} from "./sun.ts";
export {
  beamRatio,
  COMPASS_POINTS,
  compassPoint,
  horizonAngle,
  horizonAt,
  horizonShade,
  planeFit,
  slopeAspect,
  type CompassPoint,
  type HeightPoint,
  type HorizonShadeOptions,
  type PlaneFit,
  type PlaneGradient,
  type RaySample,
  type SlopeAspect,
  type SlopeAspectOptions,
} from "./terrain.ts";
export {
  fromPosition,
  latLon,
  normalizeLon,
  parseLatLon,
  toPosition,
  type LatLon,
  type Position,
} from "./point.ts";
export {
  centralAngleRadians,
  destinationKm,
  destinationMeters,
  distanceKm,
  distanceMeters,
  EARTH_MEAN_RADIUS_KM,
  EARTH_MEAN_RADIUS_METERS,
  fromUnitVector,
  initialBearing,
  intermediatePoint,
  toUnitVector,
  type UnitVector,
} from "./sphere.ts";
export { groupsWithinKm } from "./groups.ts";
export {
  geodesicDirect,
  geodesicInverse,
  WGS84,
  type Ellipsoid,
  type GeodesicDirect,
  type GeodesicInverse,
} from "./geodesic.ts";
export {
  bboxCenter,
  bboxContains,
  bboxGrowKm,
  bboxGrowMeters,
  bboxIntersects,
  bboxOfGeoJson,
  bboxOfPoints,
  fromGeoJsonBBox,
  toGeoJsonBBox,
  type BBox,
} from "./bbox.ts";
export {
  followsRightHandRule,
  locatePoint,
  MAX_GEOMETRY_LONGITUDE,
  polygonIntersectsBBox,
  polygonsIntersect,
  rewind,
  ringWinding,
  type PointLocation,
  type RingWinding,
} from "./polygon.ts";
export { areaSquareMeters, commonAreaSquareMeters, overlapAreaSquareMeters } from "./area.ts";
export { bufferKm, bufferMeters, DEFAULT_MAX_BUFFER_CELLS, type BufferOptions } from "./buffer.ts";
export { densify, MAX_DENSIFY_POSITIONS } from "./densify.ts";
export { gridRegion, type GridAxis, type GridRegionOptions, type ValueGrid } from "./grid.ts";
export { DEFAULT_REFRACTION, lineOfSight, viewshed, type Sight, type SightOptions, type Viewshed } from "./sight.ts";
export {
  joinLines,
  lengthNearLines,
  lineReference,
  nearestOnLine,
  pointAlongLine,
  type LengthNearLines,
  type LineOptions,
  type LinePart,
  type LineReference,
  type LineSide,
  type NearestOnLine,
} from "./line.ts";
export { pointLocator, type PointLocator } from "./locator.ts";
export {
  DRIVE,
  nearestNode,
  ONEWAY_BACKWARD,
  ONEWAY_FORWARD,
  roadGraph,
  routeLine,
  snapToRoad,
  TRAVEL_MODES,
  WALK,
  wayAccess,
  type ImpliedOneway,
  type NearestNode,
  type RoadEdge,
  type RoadGraph,
  type RoadGraphOptions,
  type RoadNode,
  type RoadSnap,
  type RouteLine,
  type SnapOptions,
  type TravelMode,
  type WayAccess,
} from "./roads.ts";
export { routeSteps, TURN_DEGREES, type RouteStep, type RouteStepsOptions, type RouteTurn, type TurnDegrees } from "./steps.ts";
export {
  circleKm,
  circleMeters,
  DEFAULT_CIRCLE_VERTICES,
  MAX_CIRCLE_VERTICES,
  type CircleOptions,
} from "./circle.ts";
export {
  distanceBetweenGeometriesKm,
  distanceBetweenGeometriesMeters,
  distanceToGeometryKm,
  distanceToGeometryMeters,
} from "./distance.ts";
export {
  regionSimplifier,
  SIMPLIFY_STEP_WORK,
  simplifyLines,
  simplifyRegions,
  simplifyRegionsSteps,
  type Region,
  type SimplifySteps,
} from "./simplify.ts";
export {
  decodeGeohash,
  DEFAULT_GEOHASH_PRECISION,
  DEFAULT_MAX_GEOHASH_CELLS,
  GEOHASH_ALPHABET,
  geohash,
  geohashesInBBox,
  geohashNeighbor,
  geohashNeighbors,
  MAX_GEOHASH_PRECISION,
  type GeohashCell,
  type GeohashDirection,
  type GeohashNeighbors,
} from "./geohash.ts";
export {
  MAX_GEOJSON_DEPTH,
  parseGeoJson,
  parseGeometry,
  type Feature,
  type FeatureCollection,
  type GeoJson,
  type GeoJsonBBox,
  type GeoJsonObject,
  type GeoJsonProperties,
  type Geometry,
  type GeometryCollection,
  type LineString,
  type MultiLineString,
  type MultiPoint,
  type MultiPolygon,
  type Point,
  type Polygon,
} from "./geojson.ts";
export { US_STATES, usState, type UsState, type UsStateKind } from "./us-states.ts";
export { US_STATE_BOX_MARGIN_KM, usStateBox, usStatesNear } from "./us-state-boxes.ts";
