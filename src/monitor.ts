import { assertSaved, iso, json, live, machine, num, saveBody, site, socketURL, str, stream } from "./bridge.ts";
import type { Adapter, Feed, Fleet, Row, Series } from "./bridge.ts";
import { carrierTasks, carriers } from "./core/carriers.ts";
import type { Availability } from "./meridian/status/types";
import type { NodeBasicInfo } from "./core/types";
import { getNodePublicIps, resolveNodeIpCities } from "./core/ipGeo.ts";

const configPath = "/api/themes/timefall/config";
const adminURL = "/admin";
export function monitorFleet(me: Row, packet: Row, settings: Row): Fleet {
  const admin = me.authed === true && packet.admin === true;
  const locked = !admin && me.public_page === false;
  const state: Fleet = {
    info: site(str(me.site_name) || "Monitor", settings, locked),
    admin, hours: Math.max(1, num(me.history_days) || 1) * 24, nodes: [],
    snapshot: { online: [], data: Object.create(null) },
  };
  if (locked) return state;
  for (const row of packet.nodes || []) {
    if (!admin && row.public === false) continue;
    const m = row.metrics;
    const node = machine(row, {
      publicNode: row.public === true, public_remark: str(row.public_remark),
      ipv4: admin ? str(row.ipv4) || str(row.ip) : "", ipv6: admin ? str(row.ipv6) : "",
      mem_total: num(m?.mem_total ?? row.mem_total), swap_total: num(m?.swap_total ?? row.swap_total),
      disk_total: num(m?.disk_total ?? row.disk_total),
      traffic_limit_type: ({ rx: "down", tx: "up", in: "down", out: "up" } as Row)[row.traffic_mode] || row.traffic_mode,
      month: { rx: num(row.month_rx), tx: num(row.month_tx), used: row.month_used == null ? undefined : num(row.month_used),
        reset: num(row.traffic_reset_day), base: row.traffic_base === 1000 ? 1000 : 1024 },
    });
    state.nodes.push(node);
    if (row.online) state.snapshot.online.push(node.uuid);
    if (m) state.snapshot.data[node.uuid] = live(m, num(row.last_seen) * 1000);
  }
  return state;
}

export function monitorSeries(raw: Row): Series {
  return {
    records: (raw.metrics ?? []).map((r: Row) => ({
      time: iso(num(r.ts) * 1000), cpu: r.cpu, ram: r.mem_used, swap: r.swap_used, disk: r.disk_used,
      net_in: r.net_rx, net_out: r.net_tx, connections: r.tcp, connections_udp: r.udp, process: r.procs,
    })),
    tasks: Object.entries(raw.probes ?? {}).map(([id, name]) => ({
      id: Number(id), name: str(name), interval: raw.step, windowLoss: num(raw.loss?.[id]),
    })),
    ping: (raw.ping ?? []).map((p: Row) => ({
      time: iso(num(p.ts) * 1000), task_id: num(p.task_id), value: p.latency == null ? -1 : num(p.latency),
      loss: p.loss ?? (p.latency == null ? 100 : 0),
    })),
  };
}

// A missing complete bucket counts as downtime only after the first observation.
// Partial days before installation and the current, unfinished bucket are excluded.
export function estimate(raw: Row, hours: number, now = Date.now() / 1000): Availability | undefined {
  const step = num(raw.step);
  if (!step || !raw.metrics?.length) return;
  const end = Math.floor(now / step) * step;
  const first = Math.max(end - hours * 3600, num(raw.metrics[0].ts));
  const counts = new Map<number, number>();
  for (const r of raw.metrics) if (r.minutes != null) counts.set(r.ts, num(r.minutes));
  if (!counts.size || first >= end) return;
  function interval(from: number, to: number) {
    if (from < first || to <= from) return null;
    let up = 0;
    for (let t = Math.floor(from / step) * step; t < to; t += step) {
      const share = (Math.min(t + step, to) - Math.max(t, from)) / step;
      up += Math.min(step, (counts.get(t) ?? 0) * 60) * share;
    }
    return { percent: 100 * up / (to - from), lost: Math.round((to - from - up) / 60) };
  }
  const date = new Date(now * 1000);
  const day = (offset: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime() / 1000;
  const dates = Array.from({ length: 30 }, (_, i) => interval(day(i - 29), Math.min(end, day(i - 28))));
  return {
    h24: interval(end - 86400, end)?.percent ?? null,
    d30: interval(end - 30 * 86400, end)?.percent ?? null,
    days: dates.map(x => x?.percent ?? null), down: dates.map(x => x?.lost ?? null),
  };
}

let active = 0, epoch = 0;
const waiting: (() => void)[] = [];
const pending = new Map<string, Promise<Row>>();
function metrics(id: string, hours: number, kind = "") {
  const url = "/api/nodes/" + encodeURIComponent(id) + "/metrics?hours=" + hours +
    "&points=" + (kind === "ping" ? 60 : 1440) + (kind ? "&series=" + kind : "");
  if (pending.has(url)) return pending.get(url)!;
  const generation = epoch;
  const req = (async () => {
    if (active >= 2) await new Promise<void>(resolve => waiting.push(resolve));
    active++;
    try {
      if (generation !== epoch || document.hidden) throw new Error("Inactive");
      try { return await json(url); } catch (error) {
        if ((error as Row).status !== 503 || generation !== epoch) throw error;
        await new Promise(resolve => setTimeout(resolve, 1200 + Math.random() * 800));
        if (generation !== epoch || document.hidden) throw error;
        return await json(url);
      }
    } finally {
      active--;
      waiting.shift()?.();
    }
  })();
  pending.set(url, req);
  const clear = () => { if (pending.get(url) === req) pending.delete(url); };
  req.then(clear, clear);
  return req;
}

let saveQueue: Promise<unknown> = Promise.resolve();
function update(patch: (previous: Row) => Row) {
  const commit = saveQueue.catch(() => {}).then(async () => {
    const current = await json(configPath);
    const changes = patch(current);
    if (!Object.keys(changes).length) return;
    const next = { ...current, ...changes };
    if (new Blob([JSON.stringify(next)]).size > 65536) throw new Error("主题配置超过 64 KiB");
    await json(configPath, saveBody("PUT", next));
    assertSaved(await json(configPath), changes);
  });
  saveQueue = commit;
  return commit;
}

// Publish only coarse city information for *public* machines after explicit opt-in.
// IP addresses never enter theme configuration. Manual coordinates always win.
async function locate(nodes: NodeBasicInfo[], signal: AbortSignal, settings: Row) {
  const saved = settings.city_cache ?? {};
  const needs = nodes.filter(n => n.publicNode && !(saved[n.uuid]?.until > Date.now()) && getNodePublicIps(n).length);
  if (!needs.length) return;
  const found: Row = {};
  await resolveNodeIpCities(needs, signal, (ip, geo) => {
    if (!geo.city) return;
    for (const n of needs) if (getNodePublicIps(n).includes(ip)) {
      found[n.uuid] = { city: geo.city, cc: geo.countryCode || n.region, lat: +geo.lat.toFixed(3),
        lng: +geo.lng.toFixed(3), until: Date.now() + 2592000000 };
    }
  });
  if (signal.aborted || !Object.keys(found).length) return;
  const latest = await json("/api/nodes");
  if (!latest.admin || signal.aborted) return;
  const ids = new Set(latest.nodes.filter((n: Row) => n.public === true).map((n: Row) => str(n.id)));
  const preview = Object.entries(found).map(([id, geo]) => nodes.find(n => n.uuid === id)?.name + " → " + geo.city).join("\n");
  let approved = false;
  try { approved = localStorage.getItem("timefall.cityConsent") === "yes"; } catch { /* require confirmation */ }
  if (!approved) {
    if (!confirm("确认共享以下公开节点的城市和近似坐标，并允许本浏览器每 30 天刷新？\n" + preview)) return;
    try { localStorage.setItem("timefall.cityConsent", "yes"); } catch { /* session only */ }
  }
  await update(current => {
    if (signal.aborted || current.ip_geolocation !== true) return {};
    const city_cache = Object.fromEntries(Object.entries({ ...current.city_cache, ...found })
      .filter(([id, geo]) => ids.has(id) && (geo as Row)?.until > Date.now()));
    settings.city_cache = city_cache;
    return { city_cache };
  });
}
function start(feed: Feed) {
  let close: (() => void) | undefined, control = new AbortController(), retry = 0, timer = 0;
  const sampled = new Map<string, number>();
  function stop() {
    epoch++;
    clearTimeout(timer);
    control.abort();
    close?.();
    pending.clear();
  }
  async function boot() {
    stop();
    if (document.hidden) return;
    control = new AbortController();
    const { signal } = control;
    try {
      const me = await json("/api/me");
      if (signal.aborted) return;
      if (!me.authed && me.public_page === false) {
        feed.update(monitorFleet(me, {}, {}));
        return;
      }
      const [settings, initial] = await Promise.all([json(configPath), json("/api/nodes")]);
      if (signal.aborted) return;
      const state = monitorFleet(me, initial, settings);
      feed.update(state);

      let working = false, ipKey = "";
      async function enrich(fleet: Fleet) {
        if (working || signal.aborted) return;
        working = true;
        try {
          if (fleet.admin && settings.ip_geolocation === true) {
            const key = fleet.nodes.filter(n => n.publicNode).map(n => n.uuid + getNodePublicIps(n).join()).join("|");
            if (key !== ipKey) {
              ipKey = key;
              let consent = false;
              try { consent = localStorage.getItem("timefall.cityConsent") === "yes"; } catch { /* confirm below */ }
              const initial = !consent && fleet.nodes.some(n => n.publicNode && !(settings.city_cache?.[n.uuid]?.until > Date.now()) && getNodePublicIps(n).length);
              if (initial && !confirm("将公开节点公网 IP 发送给 ip.sb、ipwho.is、ipinfo.io 或 ipapi.co 查询城市？结果预览确认后再共享。")) return;
              void locate(fleet.nodes, signal, settings).catch(error => { if (!signal.aborted) console.warn("Timefall", error); });
            }
          }
          const hours = Math.min(720, fleet.hours);
          for (const node of fleet.nodes) {
            if (signal.aborted) break;
            if ((sampled.get(node.uuid) ?? 0) > Date.now()) continue;
            await new Promise(resolve => setTimeout(resolve, 350));
            if (signal.aborted) break;
            try {
              const raw = await metrics(node.uuid, hours, "metrics");
              const data = estimate(raw, hours);
              if (data && !signal.aborted) feed.available(node.uuid, data);
              sampled.set(node.uuid, Date.now() + 900000);
            } catch { sampled.set(node.uuid, Date.now() + 60000); }
          }
        } finally { working = false; }
      }
      void enrich(state);
      close = stream(socketURL(location.origin, typeof DecompressionStream === "function" ? "?gzip" : ""), feed, packet => {
        if (!Array.isArray(packet.nodes)) return;
        if (packet.admin !== initial.admin) { location.reload(); return; }
        retry = 0;
        const next = monitorFleet(me, packet, settings);
        feed.update(next);
        void enrich(next);
      }, undefined, () => {
        // Hub closes the stream when a session ends. Re-check the audience before rendering again.
        if (signal.aborted) return;
        if (state.admin) {
          json("/api/me").then(me => {
            if (!me.authed && !signal.aborted) location.reload();
          }).catch(() => {});
        }
        timer = window.setTimeout(boot, Math.min(60000, 1500 * 2 ** retry++));
      });
    } catch (error) {
      if (signal.aborted) return;
      console.warn("Monitor", error);
      feed.status("Disconnected");
      if (retry < 5) timer = window.setTimeout(boot, 2000 * 2 ** retry++);
    }
  }
  document.addEventListener("visibilitychange", boot);
  void boot();
}
export const platform: Adapter = {
  cf: false, name: "Monitor", home: "https://github.com/monitor-probe/monitor", admin: adminURL,
  repo: "monitor-theme-timefall", start,
  save: patch => update(() => patch.ip_geolocation === false ? { ...patch, city_cache: {} } : patch),
  history: async (id, hours) => monitorSeries(await metrics(id, hours)),
  cards: async id => {
    const { tasks, ping } = monitorSeries(await metrics(id, 1, "ping"));
    return carrierTasks(tasks, id).flatMap((task, i) => {
      if (!task) return [];
      const recent = ping.filter(p => p.task_id === task.id && Date.parse(p.time) > Date.now() - 900000);
      if (!recent.length) return [];
      const delays = recent.filter(p => p.value >= 0);
      return [{ label: carriers[i], ms: delays.length ? delays.reduce((sum, p) => sum + p.value, 0) / delays.length : null,
        loss: recent.reduce((sum, p) => sum + num(p.loss), 0) / recent.length }];
    });
  },
};
