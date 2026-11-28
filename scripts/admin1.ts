/**
 * This script writes `packages/geo/src/admin1-data.ts`: the first-level divisions of GeoNames, each with its ISO 3166-2
 * code from Wikidata when the code is clear.
 *
 * Usage: `node scripts/admin1.ts <admin1CodesASCII.txt> <wikidata.json> <date of the read>`
 *
 * - `admin1CodesASCII.txt` comes from https://download.geonames.org/export/dump/ (CC BY 4.0).
 * - `wikidata.json` is the result of this query at https://query.wikidata.org/sparql (CC0), in the JSON format:
 *   `SELECT ?item ?iso ?gn WHERE { ?item wdt:P300 ?iso ; wdt:P1566 ?gn . }`
 *
 * A division gets a code only when Wikidata gives exactly one code of its country for its GeoNames id. The script does
 * no fetch: a person reads the two files, and the script joins them.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

interface Binding {
  readonly iso: { readonly value: string };
  readonly gn: { readonly value: string };
}

const [admin1Path, wikidataPath, readDate] = process.argv.slice(2);
if (admin1Path === undefined || wikidataPath === undefined || readDate === undefined || !/^\d{4}-\d{2}-\d{2}$/u.test(readDate)) {
  throw new Error("Usage: node scripts/admin1.ts <admin1CodesASCII.txt> <wikidata.json> <YYYY-MM-DD>");
}

const codesOf = new Map<string, Set<string>>();
const bindings = (JSON.parse(readFileSync(wikidataPath, "utf8")) as { results: { bindings: Binding[] } }).results.bindings;
for (const binding of bindings) {
  const codes = codesOf.get(binding.gn.value) ?? new Set<string>();
  codes.add(binding.iso.value.toUpperCase());
  codesOf.set(binding.gn.value, codes);
}

const lines: string[] = [];
let withCode = 0;
for (const line of readFileSync(admin1Path, "utf8").split(/\r?\n/u)) {
  if (line.trim() === "") continue;
  const [key, name, , geonameId] = line.split("\t");
  if (key === undefined || name === undefined || geonameId === undefined || !/^\d+$/u.test(geonameId)) throw new Error(`A bad row: ${line}`);
  const country = key.slice(0, key.indexOf("."));
  const codes = [...(codesOf.get(geonameId) ?? [])].filter((code) => code.startsWith(`${country}-`));
  const iso = codes.length === 1 ? (codes[0] ?? "") : "";
  if (iso !== "") withCode += 1;
  if (/[\t\n\\"]/u.test(name)) throw new Error(`A name with a tab, a quote or a backslash: ${name}`);
  lines.push(`  "${geonameId}\\t${key}\\t${iso}\\t${name}",`);
}

const target = fileURLToPath(new URL("../packages/geo/src/admin1-data.ts", import.meta.url));
writeFileSync(
  target,
  `/**
 * The data of the entry \`./admin1\`. The script \`scripts/admin1.ts\` writes this file. Do not change it by hand.
 *
 * Each row is \`<GeoNames id> TAB <country>.<admin1 code> TAB <ISO 3166-2 code or empty> TAB <name>\`.
 *
 * - The divisions, their ids and their names: GeoNames (https://www.geonames.org/), \`admin1CodesASCII.txt\`, read on
 *   ${readDate}, under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The change: the ISO 3166-2 column.
 * - The ISO 3166-2 codes: Wikidata (https://www.wikidata.org/), the properties P300 and P1566, read on ${readDate},
 *   under CC0.
 * - ${lines.length} divisions, ${withCode} with an ISO 3166-2 code.
 *
 * @packageDocumentation
 */

/** The date of the read of the two sources. */
export const ADMIN1_READ_DATE = "${readDate}";

/** The rows of the divisions, in the order of GeoNames. */
export const ADMIN1_ROWS: readonly string[] = [
${lines.join("\n")}
];
`,
);
console.log(`${lines.length} divisions, ${withCode} with an ISO 3166-2 code: ${target}`);
