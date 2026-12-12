import test from "node:test";
import assert from "node:assert/strict";
import { loadCountry, searchPlaces } from "../src/core/coordinates.ts";
import { resolveNodesGeo } from "../src/core/cityResolver.ts";

test("offline map places retain their coordinates across locales", async () => {
  for (const [region, name, label, lat, lng] of [
    ["US", "Manassas 01", "马纳萨斯", 38.75, -77.47], ["CA", "OVH-BHS", "博阿努瓦", 45.31, -73.87],
    ["DE", "DE-NBG-01", "纽伦堡", 49.45, 11.08], ["US", "Austin", "奥斯汀", 30.27, -97.74],
    ["HK", "Kwai Chung", "葵涌", 22.36, 114.14], ["HK", "Shek Kip Mei", "石硖尾", 22.33, 114.17],
    ["US", "DMIT-LAX", "洛杉矶", 34.05, -118.24],
  ]) {
    await loadCountry(region);
    const locate = lang => resolveNodesGeo([{ uuid: "node", region, name }], undefined, lang).get("node");
    const geo = locate("zh-Hans");
    assert.equal(geo.cityLabel, label, name);
    assert.ok(Math.hypot(geo.lat - lat, geo.lng - lng) < .05, name);
    assert.equal(locate("zh-Hant").lat, geo.lat);
    assert.equal(locate("en").lng, geo.lng);
  }
});
test("ambiguous and missing labels stay approximate until explicitly placed", async () => {
  await loadCountry("US");
  const pick = (name, override) => resolveNodesGeo([{ uuid: "r1", region: "US", name }], override, "en").get("r1");
  assert.ok(searchPlaces("US", "Orange").filter(p => p.name === "Orange").length > 1);
  for (const name of ["US-01", "Orange", "Frankfurt"]) assert.equal(pick(name).source, "country");
  const manual = pick("US-01", JSON.stringify({ r1: { city: "Orange", lat: 33.78, lng: -117.85, cc: "US" } }));
  assert.equal(manual.source, "explicit");
  assert.equal(manual.cityLabel, "Orange");
});
