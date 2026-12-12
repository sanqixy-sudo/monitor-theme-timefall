// Only run when updating the dictionaries. Normal builds use the checked-in modules.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import JSZip from "jszip";
import OpenCC from "opencc-js";
import { cityKey, cityRegion } from "../src/core/cityKey.ts";

// Natural Earth Populated Places, 1:10m, public domain. Pin the DBF layout and data.
const url = "https://naturalearth.s3.amazonaws.com/5.1.2/10m_cultural/ne_10m_populated_places.zip";
const hash = "cd149186f03d2603e0410da399b980a4357d0ac32d3a2305a49ed3dffcc41d7b";
const dest = new URL("../src/core/places/", import.meta.url);
const toHans = OpenCC.Converter({ from: "tw", to: "cn" });
const toHant = OpenCC.Converter({ from: "cn", to: "tw" });

async function download() {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Natural Earth download failed: " + response.status);
  return Buffer.from(await response.arrayBuffer());
}

// Read just the UTF-8 attribute table. No map geometry or coordinates are distributed here.
function* records(dbf) {
  const count = dbf.readUInt32LE(4);
  const header = dbf.readUInt16LE(8);
  const size = dbf.readUInt16LE(10);
  const fields = [];
  for (let pos = 32; pos < header - 1; pos += 32) {
    fields.push([dbf.toString("ascii", pos, pos + 11).split("\0")[0], dbf[pos + 16]]);
  }
  for (let i = 0; i < count; i++) {
    let pos = header + i * size;
    if (dbf[pos++] === 0x2a) continue;
    const row = {};
    for (const [field, length] of fields) {
      if (field.startsWith("NAME") || field === "ISO_A2" || ["ADM0_A3","ADM1NAME","LATITUDE","LONGITUDE","NE_ID"].includes(field)) {
        row[field] = dbf.toString("utf8", pos, pos + length).trim();
      }
      pos += length;
    }
    yield row;
  }
}

const bytes = process.argv[2] ? await readFile(process.argv[2]) : await download();
if (createHash("sha256").update(bytes).digest("hex") !== hash) throw new Error("Unexpected Natural Earth archive");
const zip = await JSZip.loadAsync(bytes);
const dbf = await zip.file("ne_10m_populated_places.dbf").async("nodebuffer");
const languages = {
  DE: "DE", AT: "DE", CH: "DE", FR: "FR", BE: "FR", CA: "FR", IT: "IT", JP: "JA",
  KR: "KO", RU: "RU", UA: "UK", ES: "ES", MX: "ES", NL: "NL", TR: "TR", BR: "PT",
  PT: "PT", PL: "PL", GR: "EL", HU: "HU", VN: "VI", IL: "HE", IN: "HI", IR: "FA",
  SA: "AR", EG: "AR", AE: "AR", ID: "ID", SE: "SV",
};
const entries = new Map();
function add(cc, aliases, hans, hant, override = false) {
  if (!cityRegion(cc) || !/\p{Script=Han}/u.test(hans)) throw new Error(cc + " " + hans);
  const value = hans === hant ? [hans] : [hans, hant];
  for (const alias of aliases) {
    if (!alias || alias === "-99") continue;
    const key = cityKey(cc, alias);
    if (key.length <= 3) continue;
    // Conflicting city names in the same country cannot be resolved from the label alone.
    if (!override && entries.has(key) && entries.get(key)?.[0] !== hans) entries.set(key, null);
    else entries.set(key, value);
  }
}

const coords = new Map();
function addPlace(cc, aliases, hans, hant, lat, lng, admin) {
  const region = cityRegion(cc);
  const data = coords.get(region) ?? [];
  if (!region || !aliases[0] || !Number.isFinite(lat + lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error(aliases[0]);
  data.push([cc, aliases[0], hans, hant, +lat.toFixed(4), +lng.toFixed(4), admin, ...new Set(aliases.slice(1).filter(a => a && a !== aliases[0] && a !== "-99"))]);
  coords.set(region, data);
}
let places = 0;
for (const row of records(dbf)) {
  const cc = row.ISO_A2 === "-99" ? { SOL: "SO", KOS: "XK", CYN: "CY" }[row.ADM0_A3] : row.ISO_A2;
  const aliases = [row.NAME, row.NAMEASCII, row.NAME_EN, row["NAME_" + languages[cc]]];
  add(cc, aliases, toHans(row.NAME_ZH), toHant(row.NAME_ZHT || row.NAME_ZH));
  addPlace(cc, aliases, toHans(row.NAME_ZH), toHant(row.NAME_ZHT || row.NAME_ZH), +row.LATITUDE, +row.LONGITUDE, row.ADM1NAME);
  places++;
}

const file = await readFile(new URL("hosting-cities.txt", import.meta.url), "utf8");
// GeoNames Gazetteer via cities.json 1.1.67, CC BY 4.0. Use only the named hosting regions.
const extras = JSON.parse(await readFile(new URL("hosting-centres.json", import.meta.url), "utf8"));
let custom = 0;
for (const line of file.split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const [, cc, hans, aliases] = line.match(/^([A-Z]{2}) (\S+) (.+)$/) ?? [];
  if (!cc) throw new Error("Invalid hosting city: " + line);
  add(cc, aliases.split("|"), hans, toHant(hans), true);
  for (const [lat, lng, admin] of extras[cc + "/" + aliases.split("|")[0]] || []) {
    addPlace(cc, aliases.split("|"), hans, toHant(hans), lat, lng, admin);
  }
  custom++;
}

const regions = new Map();
const countries = new Set();
let keys = 0;
for (const key of [...entries.keys()].sort()) {
  const value = entries.get(key);
  if (!value) continue;
  const cc = key.slice(0, 2);
  countries.add(cc);
  const region = cityRegion(cc);
  if (!regions.has(region)) regions.set(region, []);
  regions.get(region).push("  " + JSON.stringify(key) + ": " + JSON.stringify(value));
  keys++;
}
await mkdir(dest, { recursive: true });
for (const [region, lines] of regions) {
  const header = "// Generated by scripts/build-city-names.mjs. Do not edit.\nexport default {\n";
  await writeFile(new URL("cities-" + region + ".js", dest), header + lines.join(",\n") + "\n};\n");
}
console.log({ places, custom, countries: countries.size, keys, regions: regions.size });

const directory = new URL("../src/core/coordinates/", import.meta.url);
await mkdir(directory, {recursive:true});
for (const [region, rows] of coords) await writeFile(new URL("geo-" + region + ".js", directory),
  "// Natural Earth and GeoNames (CC BY 4.0). See DATA.md for attribution and changes.\nexport default [\n" +
  rows.map(row => "  " + JSON.stringify(row)).join(",\n") + "\n];\n");
console.log("Coordinate entries", [...coords.values()].flat().length);
