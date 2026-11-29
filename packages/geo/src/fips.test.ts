import { describe, expect, it } from "vitest";
import { countryOfFips, FIPS_COUNTRIES, FIPS_SOURCES, fipsOfCountry } from "./fips.ts";

describe("the FIPS 10-4 country codes", () => {
  it("gives the ISO 3166-1 code where the two systems differ", () => {
    const cases: Record<string, string> = { AU: "AT", AS: "AU", UK: "GB", GM: "DE", SP: "ES", SZ: "CH", CH: "CN", RS: "RU", UP: "UA", EZ: "CZ", LO: "SK", GV: "GN", EK: "GQ", US: "US" };
    for (const [fips, iso] of Object.entries(cases)) expect(countryOfFips(fips)?.iso3166, fips).toBe(iso);
  });

  it("gives the country of a territory, and not the ISO country of the same two letters", () => {
    // In FIPS 10-4, BQ is Navassa Island and AX is Akrotiri. In ISO 3166-1, BQ is Bonaire and AX is the Aland Islands.
    expect(countryOfFips("bq")).toEqual({ fips: "BQ", iso3166: "UM", subdivision: "UM-76", rule: "subdivision", name: "Navassa Island" });
    expect(countryOfFips("AX")).toMatchObject({ iso3166: "GB", rule: "country" });
    expect(fipsOfCountry("PS").map((row) => row.fips)).toEqual(["GZ", "WE"]);
  });

  it("gives no country for a code with no clear country, a withdrawn country or a code that is not FIPS", () => {
    for (const code of ["PG", "OS", "UU", "NT", "YI", "", "XX", "USA"]) expect(countryOfFips(code), code).toBeUndefined();
    expect(fipsOfCountry("AN")).toEqual([]);
  });

  it("has unique codes in the correct forms", () => {
    expect(new Set(FIPS_COUNTRIES.map((row) => row.fips)).size).toBe(FIPS_COUNTRIES.length);
    for (const row of FIPS_COUNTRIES) {
      expect(row.fips).toMatch(/^[A-Z]{2}$/u);
      expect(row.iso3166).toMatch(/^[A-Z]{2}$/u);
      expect(row.name).not.toBe("");
      if (row.subdivision !== undefined) expect(row.subdivision.startsWith(`${row.iso3166}-`)).toBe(true);
      expect(row.subdivision !== undefined).toBe(row.rule === "subdivision");
    }
  });

  // A gate on the next read of the sources: a join that loses codes fails here. The read of 2026-11-28 gave 267 codes:
  // 247 from GeoNames, 11 from a subdivision and 9 from a country.
  it("keeps the count of the codes", () => {
    expect(FIPS_COUNTRIES.length).toBeGreaterThanOrEqual(260);
    expect(FIPS_COUNTRIES.filter((row) => row.rule === "geonames").length).toBeGreaterThanOrEqual(240);
  });

  it("names its sources with their licenses", () => {
    expect(FIPS_SOURCES.map((source) => source.license)).toEqual(["CC BY 4.0", "CC0 1.0"]);
    for (const source of FIPS_SOURCES) expect(source.read).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
  });

  it("agrees in the two directions for each code", () => {
    for (const row of FIPS_COUNTRIES) {
      expect(countryOfFips(row.fips)).toBe(row);
      expect(fipsOfCountry(row.iso3166)).toContain(row);
    }
  });
});
