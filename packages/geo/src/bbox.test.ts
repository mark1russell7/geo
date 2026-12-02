import { describe, expect, it } from "vitest";
import {
  GeoError,
  bboxCenter,
  bboxContains,
  bboxGrowKm,
  bboxGrowMeters,
  bboxIntersects,
  bboxOfGeoJson,
  bboxOfPoints,
  destinationMeters,
  type LatLon,
  fromGeoJsonBBox,
  toGeoJsonBBox,
  type BBox,
  type GeoJson,
  type Geometry,
} from "./index.ts";

const box = (west: number, south: number, east: number, north: number): BBox => ({ west, south, east, north });

describe("bboxOfPoints", () => {
  it("is undefined for no point", () => {
    expect(bboxOfPoints([])).toBeUndefined();
  });

  it("is the point for one point", () => {
    expect(bboxOfPoints([{ lat: 48.8584, lon: 2.2945 }])).toEqual(box(2.2945, 48.8584, 2.2945, 48.8584));
  });

  it("does not cross the antimeridian without a need", () => {
    expect(bboxOfPoints([{ lat: 0, lon: -10 }, { lat: 5, lon: 10 }])).toEqual(box(-10, 0, 10, 5));
  });

  it("crosses the antimeridian when that is narrower", () => {
    expect(bboxOfPoints([{ lat: -20, lon: 177 }, { lat: -16, lon: -178 }])).toEqual(box(177, -20, -178, -16));
  });

  it("takes the box that does not cross when the two gaps are equal", () => {
    expect(bboxOfPoints([{ lat: 0, lon: -90 }, { lat: 0, lon: 90 }])).toEqual(box(-90, 0, 90, 0));
  });

  it("refuses an incorrect point with its index", () => {
    let thrown: unknown;
    try {
      bboxOfPoints([{ lat: 0, lon: 0 }, { lat: Number.NaN, lon: 0 }]);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(GeoError);
    expect((thrown as GeoError).path).toBe("[1]");
  });
});

describe("bboxOfGeoJson", () => {
  // RFC 7946, section 5.2: the box of the Fiji islands, cut at the antimeridian, is [177.0, -20.0, -178.0, -16.0].
  it("gives the RFC 7946 box of a MultiPolygon cut at the antimeridian", () => {
    const fiji: Geometry = {
      type: "MultiPolygon",
      coordinates: [
        [[[177, -20], [180, -20], [180, -16], [177, -16], [177, -20]]],
        [[[-180, -20], [-178, -20], [-178, -16], [-180, -16], [-180, -20]]],
      ],
    };
    expect(toGeoJsonBBox(bboxOfGeoJson(fiji) as BBox)).toEqual([177, -20, -178, -16]);
  });

  // RFC 7946, section 3.1.9: a MultiPolygon cut at the antimeridian, from 170 E to 170 W.
  it("gives the box of the RFC 7946 antimeridian example", () => {
    const cut: Geometry = {
      type: "MultiPolygon",
      coordinates: [
        [[[180.0, 40.0], [180.0, 50.0], [170.0, 50.0], [170.0, 40.0], [180.0, 40.0]]],
        [[[-170.0, 40.0], [-170.0, 50.0], [-180.0, 50.0], [-180.0, 40.0], [-170.0, 40.0]]],
      ],
    };
    expect(bboxOfGeoJson(cut)).toEqual(box(170, 40, -170, 50));
  });

  it("gives the box of a polygon that ends at the antimeridian without a crossing", () => {
    const east: Geometry = { type: "Polygon", coordinates: [[[170, 40], [180, 40], [180, 50], [170, 50], [170, 40]]] };
    expect(bboxOfGeoJson(east)).toEqual(box(170, 40, 180, 50));
  });

  it("reads an edge as a straight line in longitude and latitude", () => {
    // The edge from 170 to -170 goes through 0 (RFC 7946, section 3.1).
    expect(bboxOfGeoJson({ type: "LineString", coordinates: [[170, 0], [-170, 0]] })).toEqual(box(-170, 0, 170, 0));
    // With longitudes past 180, the same line crosses the antimeridian.
    expect(bboxOfGeoJson({ type: "LineString", coordinates: [[170, 0], [190, 0]] })).toEqual(box(170, 0, -170, 0));
  });

  it("gives the ends of an edge with no rounding", () => {
    // In floating point, 1.1 + (6.8 - 1.1) is less than 6.8. The box has the two ends of the edge.
    const line: Geometry = { type: "LineString", coordinates: [[1.1, 0], [6.8, 1]] };
    expect(bboxOfGeoJson(line)).toEqual(box(1.1, 0, 6.8, 1));
    expect(bboxContains(bboxOfGeoJson(line) as BBox, { lat: 1, lon: 6.8 })).toBe(true);
  });

  it("gives arcs that touch for two edges with a common position", () => {
    // In floating point, -180 + (0.1 - -180) is less than 0.1. The two edges go around the full circle with no gap.
    const around: Geometry = { type: "LineString", coordinates: [[-180, 80], [0.1, 80], [180, 80]] };
    expect(bboxOfGeoJson(around)).toEqual(box(-180, 80, 180, 80));
  });

  it("gives 0 and not -0 for a longitude of -0", () => {
    const zero = bboxOfGeoJson({ type: "LineString", coordinates: [[-0, 0], [-0, 1]] }) as BBox;
    expect(Object.is(zero.west, 0)).toBe(true);
    expect(Object.is(zero.east, 0)).toBe(true);
  });

  // RFC 7946, section 5.3: the box of a polygon around a pole has the full range of longitudes.
  it("gives the full longitude range for a polygon around a pole", () => {
    const cap: Geometry = { type: "Polygon", coordinates: [[[-180, 80], [180, 80], [180, 90], [-180, 90], [-180, 80]]] };
    expect(bboxOfGeoJson(cap)).toEqual(box(-180, 80, 180, 90));
    expect(bboxOfGeoJson({ type: "LineString", coordinates: [[0, 0], [400, 1]] })).toEqual(box(-180, 0, 180, 1));
  });

  it("reads each kind of object", () => {
    const feature: GeoJson = { type: "Feature", geometry: { type: "Point", coordinates: [1, 2] }, properties: null };
    expect(bboxOfGeoJson(feature)).toEqual(box(1, 2, 1, 2));
    expect(bboxOfGeoJson({ type: "Feature", geometry: null, properties: null })).toBeUndefined();
    const collection: GeoJson = {
      type: "FeatureCollection",
      features: [feature, { type: "Feature", geometry: null, properties: {} }, { ...feature, geometry: { type: "MultiPoint", coordinates: [[3, -4]] } }],
    };
    expect(bboxOfGeoJson(collection)).toEqual(box(1, -4, 3, 2));
    const geometries: Geometry = {
      type: "GeometryCollection",
      geometries: [
        { type: "MultiLineString", coordinates: [[[0, 0], [1, 1]]] },
        { type: "Polygon", coordinates: [[[5, 5], [6, 5], [6, 6], [5, 5]]] },
      ],
    };
    expect(bboxOfGeoJson(geometries)).toEqual(box(0, 0, 6, 6));
    expect(bboxOfGeoJson({ type: "MultiPoint", coordinates: [] })).toBeUndefined();
  });

  it("refuses a position that is not finite", () => {
    expect(() => bboxOfGeoJson({ type: "LineString", coordinates: [[0, 0], [Number.NaN, 1]] })).toThrow(GeoError);
    expect(() => bboxOfGeoJson({ type: "Point", coordinates: [0, 100] })).toThrow(GeoError);
    expect(() => bboxOfGeoJson({ type: "Circle" } as unknown as GeoJson)).toThrow(GeoError);
  });

  it("refuses collections that are nested too deep", () => {
    let geometry: Geometry = { type: "Point", coordinates: [0, 0] };
    for (let depth = 0; depth < 40; depth += 1) geometry = { type: "GeometryCollection", geometries: [geometry] };
    expect(() => bboxOfGeoJson(geometry)).toThrow(GeoError);
  });
});

describe("bboxContains", () => {
  it("contains the points of its closed area", () => {
    const b = box(-10, -5, 10, 5);
    expect(bboxContains(b, { lat: 0, lon: 0 })).toBe(true);
    expect(bboxContains(b, { lat: 5, lon: 10 })).toBe(true);
    expect(bboxContains(b, { lat: 5.1, lon: 0 })).toBe(false);
    expect(bboxContains(b, { lat: 0, lon: 11 })).toBe(false);
    expect(bboxContains(b, { lat: 0, lon: 350 })).toBe(true);
  });

  it("contains points on the two sides of the antimeridian for a box that crosses it", () => {
    const fiji = box(177, -20, -178, -16);
    expect(bboxContains(fiji, { lat: -18, lon: 178 })).toBe(true);
    expect(bboxContains(fiji, { lat: -18, lon: -179 })).toBe(true);
    expect(bboxContains(fiji, { lat: -18, lon: 180 })).toBe(true);
    expect(bboxContains(fiji, { lat: -18, lon: 0 })).toBe(false);
  });

  it("takes -180 and 180 as one longitude", () => {
    expect(bboxContains(box(170, 0, 180, 10), { lat: 5, lon: -180 })).toBe(true);
    expect(bboxContains(box(-180, 0, -170, 10), { lat: 5, lon: 180 })).toBe(true);
  });

  it("contains a pole for each longitude when it reaches the pole", () => {
    expect(bboxContains(box(0, 80, 10, 90), { lat: 90, lon: 120 })).toBe(true);
    expect(bboxContains(box(0, -90, 10, -80), { lat: -90, lon: -120 })).toBe(true);
    expect(bboxContains(box(0, 80, 10, 89), { lat: 90, lon: 5 })).toBe(false);
  });

  it("refuses an incorrect box", () => {
    expect(() => bboxContains(box(0, 10, 1, 5), { lat: 0, lon: 0 })).toThrow(GeoError);
    expect(() => bboxContains(box(0, 0, 181, 5), { lat: 0, lon: 0 })).toThrow(GeoError);
    expect(() => bboxContains(box(0, -91, 1, 5), { lat: 0, lon: 0 })).toThrow(GeoError);
    expect(() => bboxContains(box(Number.NaN, 0, 1, 5), { lat: 0, lon: 0 })).toThrow(GeoError);
  });
});

describe("bboxIntersects", () => {
  it("finds an overlap, a touch and a gap", () => {
    expect(bboxIntersects(box(0, 0, 10, 10), box(5, 5, 15, 15))).toBe(true);
    expect(bboxIntersects(box(0, 0, 10, 10), box(10, 10, 15, 15))).toBe(true);
    expect(bboxIntersects(box(0, 0, 10, 10), box(11, 0, 15, 10))).toBe(false);
    expect(bboxIntersects(box(0, 0, 10, 10), box(0, 11, 10, 15))).toBe(false);
    expect(bboxIntersects(box(2, 2, 3, 3), box(0, 0, 10, 10))).toBe(true);
  });

  it("works across the antimeridian", () => {
    const fiji = box(177, -20, -178, -16);
    expect(bboxIntersects(fiji, box(-179, -18, -170, -10))).toBe(true);
    expect(bboxIntersects(fiji, box(170, -18, 178, -10))).toBe(true);
    expect(bboxIntersects(fiji, box(-170, -18, 170, -10))).toBe(false);
    expect(bboxIntersects(box(170, 0, 180, 10), box(-180, 0, -170, 10))).toBe(true);
    expect(bboxIntersects(box(-180, -90, 180, 90), box(10, 0, 20, 10))).toBe(true);
  });

  it("finds the common pole of two boxes", () => {
    expect(bboxIntersects(box(0, 80, 10, 90), box(100, 85, 110, 90))).toBe(true);
    expect(bboxIntersects(box(0, -90, 10, -80), box(100, -90, 110, -85))).toBe(true);
  });
});

describe("bboxCenter", () => {
  it("is the middle of a box", () => {
    expect(bboxCenter(box(0, 0, 10, 20))).toEqual({ lat: 10, lon: 5 });
    expect(bboxCenter(box(-98.5, 37.25, -96.5, 38.25))).toEqual({ lat: 37.75, lon: -97.5 });
    expect(bboxCenter(box(2.5, 48.5, 2.5, 48.5))).toEqual({ lat: 48.5, lon: 2.5 });
  });

  it("is on the arc across the antimeridian for a box that crosses it", () => {
    expect(bboxCenter(box(177, -20, -178, -16))).toEqual({ lat: -18, lon: 179.5 });
    expect(bboxCenter(box(170, 0, -160, 10))).toEqual({ lat: 5, lon: -175 });
    expect(bboxCenter(box(170, 0, -170, 10))).toEqual({ lat: 5, lon: -180 });
    expect(bboxCenter(box(10, 0, -10, 10))).toEqual({ lat: 5, lon: -180 });
  });

  it("gives the longitude 0 for the full circle, and the middle latitude for a box of the two poles", () => {
    expect(bboxCenter(box(-180, -90, 180, 90))).toEqual({ lat: 0, lon: 0 });
    expect(bboxCenter(box(-180, 60, 180, 90))).toEqual({ lat: 75, lon: 0 });
  });

  it("stays in a box of one rounding step across the antimeridian", () => {
    const thin = box(179.99999999999997, 0, -179.99999999999997, 0);
    expect(bboxContains(thin, bboxCenter(thin))).toBe(true);
    const edge = box(180, 0, -180, 0);
    expect(bboxContains(edge, bboxCenter(edge))).toBe(true);
  });

  it("refuses an incorrect box", () => {
    expect(() => bboxCenter(box(0, 10, 10, 0))).toThrow(GeoError);
    expect(() => bboxCenter(box(0, 0, 190, 10))).toThrow(GeoError);
    expect(() => bboxCenter(box(Number.NaN, 0, 10, 10))).toThrow(GeoError);
  });
});

describe("GeoJSON bounding boxes", () => {
  it("reads 4 and 6 numbers", () => {
    expect(fromGeoJsonBBox([177, -20, -178, -16])).toEqual(box(177, -20, -178, -16));
    expect(fromGeoJsonBBox([1, 2, 0, 3, 4, 100])).toEqual(box(1, 2, 3, 4));
  });

  it("refuses an incorrect array", () => {
    expect(() => fromGeoJsonBBox([1, 2, 3])).toThrow(GeoError);
    expect(() => fromGeoJsonBBox([1, 5, 3, 2])).toThrow(GeoError);
    expect(() => fromGeoJsonBBox([Number.NEGATIVE_INFINITY, 0, 3, 2])).toThrow(GeoError);
  });

  it("uses the rules of parseGeoJson, with the altitudes", () => {
    const codeOf = (bbox: readonly number[]): string | undefined => {
      try {
        fromGeoJsonBBox(bbox);
      } catch (error) {
        if (error instanceof GeoError) return error.code;
        throw error;
      }
      return undefined;
    };
    // Each finite longitude is correct, as for a position. The other rules stay.
    expect(codeOf([200, 0, 210, 1])).toBeUndefined();
    expect(codeOf([-190, 0, 3, 2])).toBeUndefined();
    expect(codeOf([Number.NaN, 0, 3, 2])).toBe("not-finite");
    expect(codeOf([200, 0, Number.POSITIVE_INFINITY, 1])).toBe("not-finite");
    expect(codeOf([200, -91, 210, 1])).toBe("latitude-range");
    expect(codeOf([200, 0, 210, 91])).toBe("latitude-range");
    expect(codeOf([200, 5, 210, 1])).toBe("bbox");
    expect(codeOf([0, 0, 10, 1, 1, 5])).toBe("bbox");
    expect(codeOf([0, 0, Number.POSITIVE_INFINITY, 1, 1, 5])).toBe("not-finite");
    expect(codeOf([0, 0, 1, 1, 1, 5])).toBeUndefined();
    expect(codeOf([200, 0, -1, 210, 1, 5])).toBeUndefined();
  });

  it("keeps the range of the type BBox for the box functions", () => {
    expect(() => bboxContains(box(200, 0, 210, 1), { lat: 0, lon: 0 })).toThrow(GeoError);
    expect(() => bboxIntersects(box(0, 0, 1, 1), box(-180.5, 0, 10, 1))).toThrow(GeoError);
  });
});

describe("GeoJSON bounding boxes with longitudes past 180", () => {
  /** The box of `fromGeoJsonBBox` as `[west, south, east, north]`. */
  const read = (bbox: readonly number[]): readonly number[] => toGeoJsonBBox(fromGeoJsonBBox(bbox));

  it("does not change a box with its two longitudes from -180 to 180 (RFC 7946, section 5.2)", () => {
    for (const bbox of [
      [177, -20, -178, -16],
      [-10, 0, 10, 1],
      [170, 0, 180, 1],
      [-180, 0, -170, 1],
      [-180, 0, 180, 1],
      [180, 0, -180, 1],
      [180, 0, 180, 1],
      [-180, 0, -180, 1],
      [170, 0, -170, 1],
    ]) {
      expect(read(bbox)).toEqual(bbox);
    }
  });

  it("gives the RFC form of a box that crosses the antimeridian, in each written form", () => {
    const rfc = [170, -20, -170, -16];
    for (const west of [170, 530, -190, -550, 170 + 360 * 1000, 170 - 360 * 1000]) {
      // The east is east of the west: the written box goes from the west 20 degrees to the east.
      expect(read([west, -20, west + 20, -16])).toEqual(rfc);
    }
    // The box of the issue: the frame of the coordinates, past 180.
    expect(read([170, -20, 190, -16])).toEqual(rfc);
    expect(read([170, -20, 0, 190, -16, 10])).toEqual(rfc);
  });

  it("gives 180 for an east on the antimeridian, and -180 for a west on it", () => {
    expect(read([190, 0, 540, 1])).toEqual([-170, 0, 180, 1]);
    expect(read([-200, 0, -180, 1])).toEqual([160, 0, 180, 1]);
    expect(read([530, 0, 540, 1])).toEqual([170, 0, 180, 1]);
    expect(read([-550, 0, -540, 1])).toEqual([170, 0, 180, 1]);
    expect(read([170, 0, -540, 1])).toEqual([170, 0, 180, 1]);
    expect(read([540, 0, 550, 1])).toEqual([-180, 0, -170, 1]);
    expect(read([-540, 0, -530, 1])).toEqual([-180, 0, -170, 1]);
    expect(read([180, 0, 190, 1])).toEqual([-180, 0, -170, 1]);
  });

  it("gives the box of the antimeridian only when the west and the east are both on it", () => {
    expect(read([540, 0, 540, 1])).toEqual([-180, 0, -180, 1]);
    expect(read([-540, 0, -540, 1])).toEqual([-180, 0, -180, 1]);
    expect(read([540, 0, 180, 1])).toEqual([-180, 0, -180, 1]);
    expect(read([180, 0, -540, 1])).toEqual([-180, 0, -180, 1]);
    const line = fromGeoJsonBBox([540, 0, 540, 1]);
    expect(bboxContains(line, { lat: 0.5, lon: 180 })).toBe(true);
    expect(bboxContains(line, { lat: 0.5, lon: 179 })).toBe(false);
  });

  it("gives the full range for a span of 360 or more", () => {
    for (const [west, east] of [
      [0, 360],
      [180, 540],
      [190, 550],
      [-540, -180],
      [-540, 540],
      [-1e300, 1e300],
      [0, 1e300],
    ] as const) {
      expect(read([west, 0, east, 1])).toEqual([-180, 0, 180, 1]);
    }
  });

  it("does not give the full range for a span just below 360", () => {
    expect(read([0, 0, 360 - 2 ** -44, 1])).toEqual([0, 0, -(2 ** -44), 1]);
    expect(read([190, 0, 550 - 2 ** -43, 1])).toEqual([-170, 0, 190 - 2 ** -43 - 360, 1]);
    // The span is 360 - 3 * 2^-47. In floating point, east - west rounds to 360. The exact test keeps the gap.
    const west = -(2 ** -45 + 2 ** -47);
    const east = 360 - 2 ** -44;
    expect(east - west).toBe(360);
    const result = fromGeoJsonBBox([west, 0, east, 1]);
    expect(toGeoJsonBBox(result)).toEqual([west, 0, -(2 ** -44), 1]);
    // The gap is from -2^-44 to -(2^-45 + 2^-47), with no ends.
    expect(bboxContains(result, { lat: 0.5, lon: -(2 ** -45 + 2 ** -46) })).toBe(false);
    expect(bboxContains(result, { lat: 0.5, lon: 0 })).toBe(true);
  });

  it("is exact for large values near 2^53", () => {
    // 2^53 is 32 more than a multiple of 360.
    expect(read([2 ** 53, 0, 2 ** 53 + 2, 1])).toEqual([32, 0, 34, 1]);
    expect(read([2 ** 53 - 8, 0, 2 ** 53 + 352, 1])).toEqual([-180, 0, 180, 1]);
    expect(read([2 ** 53 - 7, 0, 2 ** 53 + 352, 1])).toEqual([25, 0, 24, 1]);
    expect(read([-(2 ** 53) - 2, 0, -(2 ** 53), 1])).toEqual([-34, 0, -32, 1]);
    // 2^53 + 148 is 180 more than a multiple of 360, so it is on the antimeridian.
    expect(read([2 ** 53 + 138, 0, 2 ** 53 + 148, 1])).toEqual([170, 0, 180, 1]);
    expect(read([2 ** 53 + 148, 0, 2 ** 53 + 158, 1])).toEqual([-180, 0, -170, 1]);
    expect(read([2 ** 53 + 140, 0, 2 ** 53 + 160, 1])).toEqual([172, 0, -168, 1]);
  });
});

describe("bboxGrowMeters", () => {
  /** The points at the distance from each corner and each edge middle, at each whole bearing. */
  const ring = (box: BBox, distance: number): LatLon[] => {
    const lons = box.west <= box.east ? [box.west, (box.west + box.east) / 2, box.east] : [box.west, box.east];
    const from = [box.south, (box.south + box.north) / 2, box.north].flatMap((lat) => lons.map((lon) => ({ lat, lon })));
    return from.flatMap((p) => Array.from({ length: 360 }, (_, b) => destinationMeters(p, b, distance)));
  };
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

  it("has each point at the distance from the box, and its edges touch the farthest point", () => {
    const box: BBox = { west: -72.6, south: 42.7, east: -71.9, north: 44.1 };
    const grown = bboxGrowMeters(box, 10_000);
    for (const p of ring(box, 10_000 * (1 - 1e-12))) expect(bboxContains(grown, p)).toBe(true);
    const degrees = (10_000 / 6_371_008.8) * (180 / Math.PI);
    expect(near(grown.south, box.south - degrees) && near(grown.north, box.north + degrees)).toBe(true);
    // The far edge is the north edge. A point at the distance from its east corner reaches the east of the result.
    const east = Math.max(...Array.from({ length: 36_000 }, (_, i) => destinationMeters({ lat: box.north, lon: box.east }, i / 100, 10_000).lon));
    expect(grown.east - east).toBeGreaterThanOrEqual(0);
    expect(grown.east - east).toBeLessThan(1e-6);
  });

  it("gives a copy for the distance 0, and agrees with bboxGrowKm", () => {
    const box: BBox = { west: 10, south: -5, east: 20, north: 5 };
    expect(bboxGrowMeters(box, 0)).toEqual(box);
    expect(bboxGrowMeters(box, 0)).not.toBe(box);
    expect(bboxGrowKm(box, 25)).toEqual(bboxGrowMeters(box, 25_000));
  });

  it("keeps a box across the antimeridian, and makes one at the antimeridian", () => {
    const across = bboxGrowMeters({ west: 179.9, south: -17, east: -179.9, north: -16 }, 5_000);
    expect(across.west).toBeGreaterThan(across.east);
    for (const p of ring({ west: 179.9, south: -17, east: -179.9, north: -16 }, 5_000 * (1 - 1e-12))) expect(bboxContains(across, p)).toBe(true);
    const made = bboxGrowMeters({ west: 179.99, south: 0, east: 179.99, north: 0 }, 5_000);
    expect(made.west).toBeGreaterThan(made.east);
    expect(bboxContains(made, { lat: 0, lon: -179.98 })).toBe(true);
  });

  it("gives each longitude at a pole, and the full sphere for half the circumference", () => {
    expect(bboxGrowMeters({ west: 10, south: 89.95, east: 11, north: 89.96 }, 10_000)).toEqual({ west: -180, south: 89.95 - (10_000 / 6_371_008.8) * (180 / Math.PI), east: 180, north: 90 });
    expect(bboxGrowMeters({ west: 0, south: 0, east: 1, north: 1 }, Math.PI * 6_371_008.8)).toEqual({ west: -180, south: -90, east: 180, north: 90 });
    const wide = bboxGrowMeters({ west: -179, south: 0, east: 179, north: 1 }, 200_000);
    expect([wide.west, wide.east]).toEqual([-180, 180]);
  });

  it("refuses a negative distance, a distance that is not finite, and a bad box", () => {
    const box: BBox = { west: 0, south: 0, east: 1, north: 1 };
    expect(() => bboxGrowMeters(box, -1)).toThrow(expect.objectContaining({ code: "radius" }));
    expect(() => bboxGrowMeters(box, Number.NaN)).toThrow(expect.objectContaining({ code: "not-finite" }));
    expect(() => bboxGrowMeters({ ...box, south: 2 }, 1)).toThrow(GeoError);
    expect(() => bboxGrowMeters(box, 1, 0)).toThrow(expect.objectContaining({ code: "radius" }));
  });
});
