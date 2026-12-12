import { platform } from "./platform";
import type { Row } from "./bridge";
import type { NodeBasicInfo } from "./core/types";
import { h } from "./meridian/status/dom";
import { currentLang, t } from "./meridian/i18n";
import { resolveCountryCode, resolveNodesGeo } from "./core/cityResolver";
import { loadCountry, searchPlaces } from "./core/coordinates";
import { ATLAS_REGION_COORDINATES } from "./core/atlasGeoData";
import { isLand } from "./meridian/status/stranding";
import manifest from "../theme.json";

function positions(value: unknown) {
  const map = JSON.parse(String(value || "{}"));
  if (!map || typeof map !== "object" || Array.isArray(map)) throw new Error("位置覆盖需为 JSON 对象");
  return map;
}
function button(label: string, click: () => void) {
  return h("button", { type: "button", onclick: click }, label) as HTMLButtonElement;
}
export function settings(nodes: NodeBasicInfo[], current: Row, selected?: string) {
  if (document.querySelector(".tf-config")) return;
  const dialog = h("dialog.tf-config", { "aria-label": t("Theme settings") }) as HTMLDialogElement;
  const message = h("span", { role: "status" });
  const changes: Row = {};
  const submit = button("保存并应用", async () => {
    if (!Object.keys(changes).length) { dialog.close(); return; }
    submit.disabled = true;
    try {
      if ("custom_coordinates" in changes) positions(changes.custom_coordinates);
      await platform.save(changes);
      location.reload();
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : "保存失败";
      submit.disabled = false;
    }
  });
  const scroll = h("section.tf-fields");
  const map = h("details", { open: true }, h("summary", "节点位置 · 地图选城")) as HTMLDetailsElement;
  const publicNodes = nodes.filter(n => n.publicNode);
  if (publicNodes.length) {
    const choose = h("select", { "aria-label": "公开节点" }, publicNodes.map(n => h("option", {
      value: n.uuid, selected: selected === n.uuid,
    }, n.name))) as HTMLSelectElement;
    const region = h("select", { "aria-label": "国家或地区" }) as HTMLSelectElement;
    const territories = new Intl.DisplayNames(currentLang(), { type: "region" });
    for (const cc of Object.keys(ATLAS_REGION_COORDINATES).filter(x => /^[A-Z]{2}$/.test(x)).sort()) {
      region.add(new Option(cc + " · " + territories.of(cc), cc));
    }
    const query = h("input", { type: "search", placeholder: "搜索城市 · City", "aria-label": "搜索城市" }) as HTMLInputElement;
    const results = h("div.tf-results");
    const view = h("canvas", { width: 640, height: 184 }) as HTMLCanvasElement;
    const ctx = view.getContext("2d")!;
    const lat = h("input", { type: "number", min: -90, max: 90, step: "any", placeholder: "纬度" }) as HTMLInputElement;
    const lng = h("input", { type: "number", min: -180, max: 180, step: "any", placeholder: "经度" }) as HTMLInputElement;
    const value = h("p");
    const mapData = () => positions(changes.custom_coordinates ?? current.custom_coordinates);
    function preview(latitude: number, longitude: number, label: string) {
      lat.value = String(latitude);
      lng.value = String(longitude);
      value.textContent = label + "  ·  " + latitude.toFixed(3) + ", " + longitude.toFixed(3);
      ctx.clearRect(0, 0, view.width, view.height);
      ctx.fillStyle = "#637f9c";
      for (let x = 0; x < 640; x += 5) for (let y = 0; y < 184; y += 5) {
        if (isLand(latitude + (92 - y) / 7, longitude + (x - 320) / 7)) ctx.fillRect(x, y, 2, 2);
      }
      ctx.save();
      ctx.translate(320, 92);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#e6f6ff";
      ctx.shadowColor = "#5baaff";
      ctx.shadowBlur = 14;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
    function assign(entry?: Row) {
      try {
        const overrides = mapData();
        if (entry) overrides[choose.value] = entry;
        else delete overrides[choose.value];
        changes.custom_coordinates = JSON.stringify(overrides);
        message.textContent = "待保存";
      } catch { message.textContent = "原位置 JSON 无效，请在后台检查"; }
    }
    async function search() {
      const cc = region.value;
      try {
        await loadCountry(cc);
        if (cc !== region.value) return;
        results.replaceChildren(...searchPlaces(cc, query.value.trim()).map(place => {
          const { name, admin, lat, lng } = place;
          const label = place["zh-Hans"] + " · " + name + " / " + admin;
          return button(label, () => {
            preview(lat, lng, label);
            assign({ cc, city: name, "zh-Hans": place["zh-Hans"], "zh-Hant": place["zh-Hant"], lat, lng });
          });
        }));
        if (!results.childElementCount) results.textContent = "未找到城市，可输入坐标";
      } catch { results.textContent = "离线地名加载失败"; }
    }
    function refresh() {
      const node = publicNodes.find(n => n.uuid === choose.value)!;
      const saved = resolveNodesGeo([node], changes.custom_coordinates ?? current.custom_coordinates, currentLang()).get(node.uuid);
      const cached = current.ip_geolocation && saved?.source !== "explicit" && current.city_cache?.[node.uuid];
      const location = cached?.until > Date.now() ? cached : saved;
      region.value = location?.cc || saved?.countryCode || resolveCountryCode(node.region);
      query.value = "";
      if (location) preview(location.lat, location.lng, location.city ?? location.cityLabel);
      else { value.textContent = "请选择国家或地区"; lat.value = lng.value = ""; ctx.clearRect(0, 0, 640, 184); }
      void search();
    }
    region.onchange = query.oninput = () => void search();
    choose.onchange = refresh;
    map.append(h("p", "选中城市后预览位置，保存后访客可见。仅列出公开节点。"),
      h("div.tf-row", choose, region), view, value, query, results,
      h("div.tf-row", lat, lng, button("使用坐标", () => {
        if (![lat, lng].every(input => input.value && input.checkValidity()) || !region.value) {
          message.textContent = "请检查经纬度和地区"; return;
        }
        assign({ cc: region.value, lat: +lat.value, lng: +lng.value });
        preview(+lat.value, +lng.value, region.value);
      }), button("恢复自动", () => { assign(); refresh(); })));
    refresh();
  } else map.append(h("p", "没有可共享位置的公开节点。"));
  scroll.append(map);
  let section = map;
  for (const field of manifest.config) {
    if (field.type === "title") {
      section = h("details", h("summary", field.label)) as HTMLDetailsElement;
      scroll.append(section);
      continue;
    }
    const key = field.key;
    if (!key || key === "custom_coordinates" || (platform.cf && ["custom_title", "ip_geolocation"].includes(key))) continue;
    const initial = current[key] ?? field.default;
    const control = field.type === "select" ? h("select", field.options?.map(option =>
      h("option", { value: option.value, selected: option.value === initial }, option.label))) as HTMLSelectElement
      : field.type === "text" ? h("textarea", String(initial ?? "")) as HTMLTextAreaElement
      : h("input", { type: field.type === "boolean" ? "checkbox" : field.type === "number" ? "number" : "text",
        checked: initial === true, value: String(initial ?? "") }) as HTMLInputElement;
    control.name = key;
    control.oninput = () => {
      changes[key] = field.type === "boolean" ? (control as HTMLInputElement).checked
        : field.type === "number" ? Number(control.value) : control.value;
      message.textContent = "待保存";
    };
    section.append(h("label", h("span", field.label, h("small", field.help)), control));
    if (key === "ip_geolocation") section.append(button("清空已同步城市", () => {
      changes.city_cache = {};
      changes.ip_geolocation = false;
      (control as HTMLInputElement).checked = false;
      message.textContent = "保存后清除并停用同步";
    }));
  }
  dialog.append(h("header", h("strong", "◇  TIMEFALL   /   " + t("Theme settings")), button("关闭", () => dialog.close())),
    scroll, h("footer", message, submit));
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
