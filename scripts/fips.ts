/**
 * This script writes `packages/geo/src/fips-data.ts`: the FIPS 10-4 country codes, each with its ISO 3166-1 code.
 *
 * Usage: `node scripts/fips.ts <countryInfo.txt> <wikidata.json> <date of the read>`
 *
 * - `countryInfo.txt` comes from https://download.geonames.org/export/dump/ (CC BY 4.0). Its column `fips` gives the
 *   FIPS 10-4 code of each country.
 * - `wikidata.json` is the result of this query at https://query.wikidata.org/sparql (CC0), in the JSON format:
 *   `SELECT ?item ?itemLabel ?fips ?sub ?ciso WHERE { ?item wdt:P901 ?fips . FILTER(STRLEN(?fips) = 2)
 *   OPTIONAL { ?item wdt:P300 ?sub } OPTIONAL { ?item wdt:P17 ?country . OPTIONAL { ?country wdt:P297 ?ciso } }
 *   SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`
 *
 * The rules, in this order:
 *
 * 1. `geonames`: a code of the column `fips` of GeoNames gets the ISO 3166-1 code of its row.
 * 2. `subdivision`: another code gets the country of its ISO 3166-2 code (P300) when Wikidata gives exactly one.
 * 3. `country`: another code gets the ISO 3166-1 code (P297) of its country (P17) when Wikidata gives exactly one.
 *
 * A code with no rule gets no row, and so does a code of a withdrawn ISO 3166-1 code (`WITHDRAWN`). The script does no fetch: a person reads the two files, and the script joins them.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

interface Binding {
  readonly item: { readonly value: string };
  readonly itemLabel?: { readonly value: string };
  readonly fips: { readonly value: string };
  readonly sub?: { readonly value: string };
  readonly ciso?: { readonly value: string };
}

const [infoPath, wikidataPath, readDate] = process.argv.slice(2);
if (infoPath === undefined || wikidataPath === undefined || readDate === undefined || !/^\d{4}-\d{2}-\d{2}$/u.test(readDate)) {
  throw new Error("Usage: node scripts/fips.ts <countryInfo.txt> <wikidata.json> <YYYY-MM-DD>");
}

const CODE = /^[A-Z]{2}$/u;
const SUBDIVISION = /^[A-Z]{2}-[A-Z0-9]{1,3}$/u;
/**
 * The ISO 3166-1 codes that ISO withdrew and that GeoNames keeps: AN (the Netherlands Antilles, 2010) and CS (Serbia and
 * Montenegro, 2006). A place does not hold them, so their FIPS codes get no row.
 */
const WITHDRAWN = new Set(["AN", "CS"]);
const checkName = (name: string): string => {
  if (name === "" || /[\t\n\\"]/u.test(name)) throw new Error(`A name that is empty or has a tab, a quote or a backslash: ${name}`);
  return name;
};

interface Row {
  readonly fips: string;
  readonly iso: string;
  readonly sub: string;
  readonly via: "geonames" | "subdivision" | "country";
  readonly name: string;
}
const rows = new Map<string, Row>();
/** The FIPS codes of the withdrawn countries. No rule gives them a row. */
const retired = new Set<string>();

for (const line of readFileSync(infoPath, "utf8").split(/\r?\n/u)) {
  if (line.trim() === "" || line.startsWith("#")) continue;
  const [iso, , , fips, name] = line.split("\t");
  if (iso === undefined || fips === undefined || name === undefined || !CODE.test(iso)) throw new Error(`A bad row: ${line}`);
  if (fips === "") continue;
  if (!CODE.test(fips) || rows.has(fips) || retired.has(fips)) throw new Error(`A bad or second FIPS code: ${line}`);
  if (WITHDRAWN.has(iso)) {
    retired.add(fips);
    continue;
  }
  rows.set(fips, { fips, iso, sub: "", via: "geonames", name: checkName(name.trim()) });
}
const fromGeonames = rows.size;

interface Item {
  readonly id: number;
  readonly label: string;
  readonly subs: Set<string>;
  readonly countries: Set<string>;
}
const itemsOf = new Map<string, Map<number, Item>>();
const bindings = (JSON.parse(readFileSync(wikidataPath, "utf8")) as { results: { bindings: Binding[] } }).results.bindings;
for (const binding of bindings) {
  const fips = binding.fips.value.toUpperCase();
  const id = /\/Q(\d+)$/u.exec(binding.item.value)?.[1];
  if (!CODE.test(fips) || id === undefined || rows.has(fips) || retired.has(fips)) continue;
  const items = itemsOf.get(fips) ?? new Map<number, Item>();
  const item = items.get(Number(id)) ?? { id: Number(id), label: binding.itemLabel?.value ?? "", subs: new Set<string>(), countries: new Set<string>() };
  const sub = binding.sub?.value.toUpperCase();
  if (sub !== undefined && SUBDIVISION.test(sub)) item.subs.add(sub);
  const country = binding.ciso?.value.toUpperCase();
  if (country !== undefined && CODE.test(country)) item.countries.add(country);
  items.set(item.id, item);
  itemsOf.set(fips, items);
}

const without: string[] = [];
for (const [fips, items] of [...itemsOf].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const all = [...items.values()].sort((a, b) => a.id - b.id);
  const subs = new Set(all.flatMap((item) => [...item.subs]));
  const countries = new Set(all.flatMap((item) => [...item.countries]));
  const label = all.find((item) => item.label !== "" && !/^Q\d+$/u.test(item.label))?.label;
  if (subs.size === 1 && label !== undefined) {
    const sub = [...subs][0] ?? "";
    rows.set(fips, { fips, iso: sub.slice(0, 2), sub, via: "subdivision", name: checkName(label) });
  } else if (countries.size === 1 && label !== undefined) {
    rows.set(fips, { fips, iso: [...countries][0] ?? "", sub: "", via: "country", name: checkName(label) });
  } else {
    without.push(`${fips} (${label ?? "no label"})`);
  }
}

const sorted = [...rows.values()].sort((a, b) => (a.fips < b.fips ? -1 : 1));
const count = (via: Row["via"]): number => sorted.filter((row) => row.via === via).length;
const target = fileURLToPath(new URL("../packages/geo/src/fips-data.ts", import.meta.url));
writeFileSync(
  target,
  `/**
 * The data of the entry \`./fips\`. The script \`scripts/fips.ts\` writes this file. Do not change it by hand.
 *
 * Each row is \`<FIPS 10-4 code> TAB <ISO 3166-1 code> TAB <ISO 3166-2 code or empty> TAB <rule> TAB <name>\`.
 *
 * - The rule \`geonames\`: GeoNames (https://www.geonames.org/), \`countryInfo.txt\`, the columns \`ISO\`, \`fips\` and
 *   \`Country\`, read on ${readDate}, under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). ${fromGeonames} codes.
 * - The rules \`subdivision\` and \`country\`: Wikidata (https://www.wikidata.org/), the properties P901, P300, P17 and
 *   P297 and the English labels, read on ${readDate}, under CC0. ${count("subdivision")} and ${count("country")} codes.
 * - ${sorted.length} codes in all. Wikidata gives ${without.length} more codes with no clear country.
 *
 * @packageDocumentation
 */

/** The date of the read of the two sources. */
export const FIPS_READ_DATE = "${readDate}";

/** The rows of the codes, in the order of the FIPS 10-4 code. */
export const FIPS_ROWS: readonly string[] = [
${sorted.map((row) => `  "${row.fips}\\t${row.iso}\\t${row.sub}\\t${row.via}\\t${row.name}",`).join("\n")}
];
`,
);
console.log(`${sorted.length} codes (${fromGeonames} geonames, ${count("subdivision")} subdivision, ${count("country")} country): ${target}`);
console.log(`With no clear country: ${without.join(", ")}`);
