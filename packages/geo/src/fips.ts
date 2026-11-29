/**
 * The FIPS 10-4 country codes, each with its ISO 3166-1 code. GDELT and other data sets of the United States name a
 * country by its FIPS 10-4 code, and a place holds ISO codes. The two systems differ: `AU` is Austria in FIPS 10-4 and
 * Australia in ISO 3166-1. A crosswalk joins them.
 *
 * - `countryOfFips` gives the country of a FIPS 10-4 code, for example `AT` (Austria) for `AU`.
 * - `fipsOfCountry` gives the FIPS 10-4 codes of an ISO 3166-1 code, for example `GZ` and `WE` for `PS`.
 * - Each row has the rule that gave its country. `geonames`: the table of the countries of GeoNames. `subdivision`: the
 *   ISO 3166-2 code of a territory in Wikidata, for example `UM-81` for Baker Island. `country`: the country of a
 *   territory in Wikidata, for example `GB` for Akrotiri.
 * - A code with no clear country has no row, for example `PG` (the Spratly Islands) and `OS` (the oceans).
 *
 * Sources: GeoNames (CC BY 4.0) and Wikidata (CC0). `FIPS_SOURCES` gives the names, the links, the licenses and the date
 * of the read. The script `scripts/fips.ts` writes the data from the two files.
 *
 * @packageDocumentation
 */

import { FIPS_READ_DATE, FIPS_ROWS } from "./fips-data.ts";

/** The rule that gave the country of a FIPS 10-4 code. */
export type FipsRule = "geonames" | "subdivision" | "country";

/** One FIPS 10-4 country code with its ISO 3166-1 code. */
export interface FipsCountry {
  /** The FIPS 10-4 code, for example `"AU"`. */
  readonly fips: string;
  /** The ISO 3166-1 alpha-2 code of the country, for example `"AT"`. */
  readonly iso3166: string;
  /** The ISO 3166-2 code of the territory, for the rule `subdivision` only, for example `"UM-81"`. */
  readonly subdivision?: string;
  /** The rule that gave the country. */
  readonly rule: FipsRule;
  /** The name, from GeoNames or the English label of Wikidata. */
  readonly name: string;
}

/** One source of the data, with its license. */
export interface FipsSource {
  readonly name: string;
  readonly url: string;
  readonly license: string;
  readonly licenseUrl: string;
  /** The date of the read, `YYYY-MM-DD`. */
  readonly read: string;
}

/** The two sources of the data. A copy of the GeoNames data must give the attribution of CC BY 4.0. */
export const FIPS_SOURCES: readonly FipsSource[] = Object.freeze([
  Object.freeze({
    name: "GeoNames, countryInfo.txt",
    url: "https://download.geonames.org/export/dump/",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    read: FIPS_READ_DATE,
  }),
  Object.freeze({
    name: "Wikidata, FIPS 10-4 (P901), ISO 3166-2 code (P300), country (P17) and ISO 3166-1 alpha-2 code (P297)",
    url: "https://query.wikidata.org/",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    read: FIPS_READ_DATE,
  }),
]);

function parse(row: string): FipsCountry {
  const [fips = "", iso3166 = "", subdivision = "", rule = "", name = ""] = row.split("\t");
  const base = { fips, iso3166, rule: rule as FipsRule, name };
  return Object.freeze(subdivision === "" ? base : { fips, iso3166, subdivision, rule: rule as FipsRule, name });
}

/** The codes, in the order of the FIPS 10-4 code. */
export const FIPS_COUNTRIES: readonly FipsCountry[] = Object.freeze(FIPS_ROWS.map(parse));

const byFips = new Map(FIPS_COUNTRIES.map((row) => [row.fips, row]));
const byIso = new Map<string, FipsCountry[]>();
for (const row of FIPS_COUNTRIES) {
  const list = byIso.get(row.iso3166) ?? [];
  list.push(row);
  byIso.set(row.iso3166, list);
}

/** This function gives the country of a FIPS 10-4 code, or `undefined`. The case is not significant. */
export function countryOfFips(code: string): FipsCountry | undefined {
  return byFips.get(code.trim().toUpperCase());
}

/**
 * This function gives the FIPS 10-4 codes of an ISO 3166-1 code, in the order of the FIPS code. The case is not
 * significant. A country can have more than one, for example its territories. A code with no FIPS code gives none.
 */
export function fipsOfCountry(code: string): readonly FipsCountry[] {
  return byIso.get(code.trim().toUpperCase()) ?? [];
}
