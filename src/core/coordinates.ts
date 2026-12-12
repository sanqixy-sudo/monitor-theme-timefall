import { cityKey, cityRegion } from "./cityKey.ts";
import type { Lang } from "../meridian/i18n.ts";

type Place = { cc: string; name: string; lat: number; lng: number; admin: string;
  "zh-Hans": string; "zh-Hant": string; aliases: string[] };
const byCountry = new Map<string, Place[]>();
const index = new Map<string, Place | null>();
const chunks = new Map<string, Promise<void>>();
const ready = new Set<string>();
const skip = new Set(["core", "main", "private", "public", "direct", "network", "speed", "digital", "alpha", "beta", "edge", "server", "central", "north", "south", "west", "east", "cloud", "free", "test", "city", "mobile", "orange", "中国", "美国"]);
export async function loadCountry(cc: string) {
  const key = cityRegion(cc);
  if (!key || ready.has(key)) return;
  let request = chunks.get(key);
  if (!request) {
    request = import(`./coordinates/geo-${key}.js`).then(({ default: rows }) => {
      for (const [code, name, hans, hant, lat, lng, admin, ...aliases] of rows) {
        const place: Place = { cc: code, name, "zh-Hans": hans, "zh-Hant": hant, lat, lng, admin,
          aliases: [name, hans, hant, ...aliases] };
        const places = byCountry.get(code) || [];
        places.push(place);
        byCountry.set(code, places);
        for (const alias of place.aliases) {
          const id = cityKey(code, alias);
          const previous = index.get(id);
          if (previous === undefined) index.set(id, place);
          else if (previous && Math.hypot(previous.lat - lat, previous.lng - lng) > .25) index.set(id, null);
        }
      }
      ready.add(key);
    }).catch(error => {
      setTimeout(() => chunks.delete(key), 60000);
      throw error;
    });
    chunks.set(key, request);
  }
  return request;
}
export function loadCoordinates(countries: string[], draw: () => void) {
  const pending = [...new Set(countries)].filter(cc => {
    const part = cityRegion(cc);
    return part && !chunks.has(part);
  });
  if (pending.length) void Promise.allSettled(pending.map(loadCountry)).then(draw);
}
export function searchPlaces(cc: string, query: string) {
  const needle = cityKey("", query).slice(1);
  return (byCountry.get(cc) ?? []).filter(p => !needle ||
    p.aliases.some(alias => cityKey("", alias).slice(1).includes(needle))).slice(0, 60);
}
export function findPlace(cc: string, text: string, lang: Lang) {
  if (!text || !byCountry.has(cc)) return;
  const words = text.normalize("NFKC").toLowerCase().replace(/[\d]+$/,"").split(/[^\p{L}\p{M}]+/u).filter(Boolean).slice(0, 32);
  for (let n = Math.min(5, words.length); n > 0; n--) {
    for (let i = 0; i <= words.length - n; i++) {
      const term = words.slice(i, i + n).join("");
      if (skip.has(term) || term.length < (/\p{Script=Han}/u.test(term) ? 2 : 4) && !/^(?:bhs|nbg)$/.test(term)) continue;
      const found = index.get(cityKey(cc, term));
      if (found) return { ...found, label: lang === "en" ? found.name : found[lang] };
    }
  }
}
