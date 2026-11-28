import { describe, expect, it } from "vitest";
import { ADMIN1, ADMIN1_SOURCES, admin1OfGeonameId, admin1OfIso3166 } from "./admin1.ts";
import { US_STATES } from "./us-states.ts";

describe("the first-level divisions", () => {
  it("has each state and the district of the United States, with the code US-<postal code>", () => {
    const us = ADMIN1.filter((division) => division.country === "US");
    const states = US_STATES.filter((state) => state.kind !== "territory").map((state) => state.usps);
    expect(us.map((division) => division.code).sort()).toEqual([...states].sort());
    for (const division of us) expect(division.iso3166).toBe(`US-${division.code}`);
  });

  it("has unique ids, and each ISO 3166-2 code is of the country of its division", () => {
    expect(new Set(ADMIN1.map((division) => division.geonameId)).size).toBe(ADMIN1.length);
    for (const division of ADMIN1) {
      expect(division.geonameId).toMatch(/^\d+$/u);
      expect(division.country).toMatch(/^[A-Z]{2}$/u);
      if (division.iso3166 !== undefined) expect(division.iso3166).toMatch(new RegExp(`^${division.country}-[A-Z0-9]{1,3}$`, "u"));
    }
  });

  // A gate on the next read of the sources: a join that loses codes fails here. The read of 2026-11-28 gave 3,865
  // divisions, 3,364 of them with a code.
  it("keeps the count of the divisions and of their codes", () => {
    expect(ADMIN1.length).toBeGreaterThanOrEqual(3800);
    expect(ADMIN1.filter((division) => division.iso3166 !== undefined).length).toBeGreaterThanOrEqual(3300);
  });

  it("names its sources with their licenses", () => {
    expect(ADMIN1_SOURCES.map((source) => source.license)).toEqual(["CC BY 4.0", "CC0 1.0"]);
    for (const source of ADMIN1_SOURCES) expect(source.read).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });
});

describe("the crosswalk", () => {
  it("gives the division of a GeoNames id and of an ISO 3166-2 code", () => {
    expect(admin1OfGeonameId("4273857")).toEqual({ geonameId: "4273857", country: "US", code: "KS", iso3166: "US-KS", name: "Kansas" });
    expect(admin1OfIso3166("us-ks").map((division) => division.geonameId)).toEqual(["4273857"]);
  });

  it("gives each division of a code that names two", () => {
    expect(admin1OfIso3166("AZ-SUS").map((division) => division.code).sort()).toEqual(["55", "56"]);
  });

  it("gives no division for an id or a code that is not a division", () => {
    expect(admin1OfGeonameId("6252001")).toBeUndefined(); // the United States, a country
    expect(admin1OfGeonameId("")).toBeUndefined();
    expect(admin1OfIso3166("US")).toEqual([]);
    expect(admin1OfIso3166("XX-YY")).toEqual([]);
  });

  it("gives the two ways for each division with a code", () => {
    for (const division of ADMIN1) {
      expect(admin1OfGeonameId(division.geonameId)).toBe(division);
      if (division.iso3166 !== undefined) expect(admin1OfIso3166(division.iso3166)).toContain(division);
    }
  });
});
