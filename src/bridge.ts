import type { LiveDataSnapshot, LiveRecord, NodeBasicInfo, PublicInfo } from "./core/types";
import type { HistoryRecord, PingTask, PingRecord } from "./core/api";
import type { Availability } from "./meridian/status/types";

export type Row = Record<string, any>;
export type Fleet = {
  nodes: NodeBasicInfo[]; snapshot: LiveDataSnapshot; info: PublicInfo;
  admin: boolean; hours: number; detail?: string; stats?: { total: number; online: number };
};
export type Series = { records: HistoryRecord[]; tasks: PingTask[]; ping: PingRecord[] };
export type Sample = { label: string; ms: number | null; loss: number | null };
export type Feed = {
  update(fleet: Fleet): void;
  status(message: string): void;
  available(id: string, data: Availability): void;
};
export interface Adapter {
  cf: boolean;
  name: string;
  home: string;
  admin: string;
  repo: string;
  start(feed: Feed): void;
  save(patch: Row): Promise<void>;
  history(id: string, hours: number): Promise<Series>;
  cards(id: string): Promise<Sample[]>;
}
export const num = (v: unknown) => Number.isFinite(Number(v)) ? Number(v) : 0;
export const str = (v: unknown) => typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
export const iso = (ms: number) => ms > 0 && ms < 8.64e15 ? new Date(ms).toISOString() : "";
export const site = (name: string, settings: Row, locked = false): PublicInfo => ({
  sitename: name, description: "", private_site: locked, disable_password_login: true,
  oauth_enable: false, oauth_provider: "", theme: "timefall", theme_settings: settings,
});
export function machine(row: Row, extra: Partial<NodeBasicInfo>): NodeBasicInfo {
  return {
    uuid: str(row.id), name: str(row.name) || str(row.id), cpu_name: str(row.cpu_name), cpu_cores: num(row.cpu_cores),
    virtualization: str(row.virt), arch: str(row.arch), os: str(row.os), kernel_version: str(row.kernel),
    gpu_name: "", region: str(row.country), mem_total: num(row.mem_total), swap_total: num(row.swap_total),
    disk_total: num(row.disk_total), version: str(row.agent_version), weight: num(row.sort), tags: str(row.tags),
    group: str(row.group), currency: str(row.currency), billing_cycle: 0,
    price: num(row.price), priceLabel: str(row.price) ? (num(row.price) <= 0 ? "Free" : [str(row.currency) + str(row.price), str(row.billing_cycle)].filter(Boolean).join(" / ")) : "",
    traffic_limit: num(row.traffic_limit), expired_at: str(row.expires_at), created_at: "", updated_at: "",
    ...extra,
  };
}
export function live(row: Row, time: number): LiveRecord {
  const [load1, load5, load15] = Array.isArray(row.load) ? row.load : str(row.load).split(/[,\s]+/);
  return {
    cpu: { usage: num(row.cpu) }, ram: { used: num(row.mem_used) }, swap: { used: num(row.swap_used) },
    load: { load1: num(load1), load5: num(load5), load15: num(load15) }, disk: { used: num(row.disk_used) },
    connections: { tcp: num(row.tcp), udp: num(row.udp) }, uptime: num(row.uptime), process: num(row.procs),
    network: { up: num(row.net_tx), down: num(row.net_rx), totalUp: num(row.total_tx), totalDown: num(row.total_rx) },
    updated_at: iso(time), message: "",
  };
}
export class ApiError extends Error {
  status: number;
  constructor(status: number) { super("HTTP " + status); this.status = status; }
}
export async function json(path: string, options: RequestInit = {}) {
  const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(16000), ...options });
  if (!response.ok) throw new ApiError(response.status);
  return response.status === 204 ? {} : response.json();
}

// One reconnect timer per subscription. Close invalidates all pending async handlers.
export function stream(url: URL, feed: Feed, accept: (data: Row) => void, subscribe?: Row, disconnected?: () => void) {
  let active = true, attempts = 0, timer = 0, socket: WebSocket | undefined;
  function connect() {
    if (!active || document.hidden) return;
    const ws = socket = new WebSocket(url);
    let previous = Promise.resolve();
    ws.onopen = () => {
      if (subscribe) ws.send(JSON.stringify(subscribe));
      feed.status("Live");
    };
    ws.onmessage = event => {
      previous = previous.then(async () => {
        if (!active || socket !== ws) return;
        const data = typeof event.data === "string" ? JSON.parse(event.data)
          : await new Response(event.data.stream().pipeThrough(new DecompressionStream("gzip"))).json();
        if (!active || socket !== ws) return;
        if (data.type === "ping") ws.send(JSON.stringify({ type: "pong", ts: data.ts }));
        else {
          if (data.nodes || data.type === "batchUpdate" || data.type === "subscribed") attempts = 0;
          accept(data);
        }
      }).catch(() => ws.close());
    };
    ws.onclose = event => {
      if (!active || socket !== ws) return;
      feed.status("Disconnected");
      if (disconnected) { disconnected(); return; }
      if (attempts < 7 && event.code !== 1008)
        timer = window.setTimeout(connect, Math.min(60000, 1200 * 2 ** attempts++) + Math.random() * 500);
    };
  }
  connect();
  return () => { active = false; clearTimeout(timer); socket?.close(); };
}

export function socketURL(base: string, query = "") {
  const url = new URL("/api/ws" + query, base);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
}
export function saveBody(method: string, value: Row): RequestInit {
  return { method, body: JSON.stringify(value), headers: { "Content-Type": "application/json" } };
}
export function assertSaved(saved: Row, patch: Row) {
  for (const [key, value] of Object.entries(patch)) {
    if (JSON.stringify(saved[key]) !== JSON.stringify(value)) throw new Error("配置未写入，请刷新后重试");
  }
}
