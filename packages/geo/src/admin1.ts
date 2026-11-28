/**
 * The first-level divisions of each country (states, provinces, regions), as GeoNames gives them, with the ISO 3166-2
 * code of each division. Data sets name a division by one of the two codes: a crosswalk joins them.
 *
 * - `admin1OfGeonameId` gives the division of a GeoNames id. Some sources name a region by this id, for example Cloudflare Radar.
 * - `admin1OfIso3166` gives the divisions of an ISO 3166-2 code, for example `US-KS`.
 * - A division has an ISO 3166-2 code only when Wikidata gives exactly one code of its country for its id. Some divisions
 *   have no code, for example the municipalities of Puerto Rico.
 *
 * Sources: GeoNames (CC BY 4.0) and Wikidata (CC0). `ADMIN1_SOURCES` gives the names, the links, the licenses and the
 * date of the read. The script `scripts/admin1.ts` writes the data from the two files.
 *
 * @packageDocumentation
 */

import { ADMIN1_READ_DATE, ADMIN1_ROWS } from "./admin1-data.ts";

/** One first-level division of a country. */
export interface Admin1 {
  /** The GeoNames id, digits only, for example `"4273857"` for Kansas. */
  readonly geonameId: string;
  /** The ISO 3166-1 alpha-2 code of the country, for example `"US"`. */
  readonly country: string;
  /** The admin1 code of GeoNames, in the country, for example `"KS"`. */
  readonly code: string;
  /** The ISO 3166-2 code, for example `"US-KS"`, or `undefined` when the code is not clear. */
  readonly iso3166?: string;
  /** The name, as GeoNames gives it. */
  readonly name: string;
}

/** One source of the data, with its license. */
export interface Admin1Source {
  readonly name: string;
  readonly url: string;
  readonly license: string;
  readonly licenseUrl: string;
  /** The date of the read, `YYYY-MM-DD`. */
  readonly read: string;
}

/** The two sources of the data. A copy of the GeoNames data must give the attribution of CC BY 4.0. */
export const ADMIN1_SOURCES: readonly Admin1Source[] = Object.freeze([
  Object.freeze({
    name: "GeoNames, admin1CodesASCII.txt",
    url: "https://download.geonames.org/export/dump/",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    read: ADMIN1_READ_DATE,
  }),
  Object.freeze({
    name: "Wikidata, ISO 3166-2 code (P300) and GeoNames ID (P1566)",
    url: "https://query.wikidata.org/",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    read: ADMIN1_READ_DATE,
  }),
]);

function parse(row: string): Admin1 {
  const [geonameId = "", key = "", iso = "", name = ""] = row.split("\t");
  const dot = key.indexOf(".");
  const base = { geonameId, country: key.slice(0, dot), code: key.slice(dot + 1), name };
  return Object.freeze(iso === "" ? base : { ...base, iso3166: iso });
}

/** The divisions, in the order of GeoNames. */
export const ADMIN1: readonly Admin1[] = Object.freeze(ADMIN1_ROWS.map(parse));

const byId = new Map(ADMIN1.map((division) => [division.geonameId, division]));
const byIso = new Map<string, Admin1[]>();
for (const division of ADMIN1) {
  if (division.iso3166 === undefined) continue;
  const list = byIso.get(division.iso3166) ?? [];
  list.push(division);
  byIso.set(division.iso3166, list);
}

/** This function gives the division of a GeoNames id, or `undefined` when the id is not a first-level division. */
export function admin1OfGeonameId(geonameId: string): Admin1 | undefined {
  return byId.get(geonameId.trim());
}

/**
 * This function gives the divisions of an ISO 3166-2 code. The case is not significant. Usually the result has one
 * division. A code can name two divisions of GeoNames, for example a town and its district. A code with no division
 * gives no division.
 */
export function admin1OfIso3166(code: string): readonly Admin1[] {
  return byIso.get(code.trim().toUpperCase()) ?? [];
}
