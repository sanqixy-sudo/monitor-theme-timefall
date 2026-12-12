import { t } from "./meridian/i18n";
import { h } from "./meridian/status/dom";
import { platform } from "./platform";


export function cardPings() {
  const visible = new Set<HTMLElement>();
  let epoch = 0;
  let busy = false;

  async function fill(slot: HTMLElement, version: number) {
    const uuid = slot.dataset.uuid!;
    const samples = await platform.cards(uuid).catch(() => []);
    if (version !== epoch || !slot.isConnected || !visible.has(slot)) return;
    const parts = samples.map(({ label, ms, loss }) => {
      const severity = loss ?? 0;
      const level = ms === null || severity >= 5 || ms >= 300 ? "crit" : severity > 0 || ms >= 200 ? "warn" : "good";
      return h("div", { "data-level": level, title: label },
        h("span", t(label)), h("b", ms === null ? t("Timeout") : Math.round(ms) + " ms",
          h("em", loss == null ? "—" : Number(loss.toFixed(1)) + "%")));
    });
    slot.replaceChildren(...parts);
    slot.hidden = !parts.length;
    slot.dataset.next = String(Date.now() + (platform.cf ? 2000 : 60000));
  }

  async function refresh() {
    if (busy || document.hidden || !visible.size) return;
    const pending = [...visible].filter(s => Number(s.dataset.next || 0) <= Date.now());
    if (!pending.length) return;
    busy = true;
    const version = epoch;
    try {
      const worker = async () => {
        while (pending.length && epoch === version && !document.hidden) {
          const slot = pending.shift()!;
          if (visible.has(slot)) await fill(slot, version);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    } finally {
      busy = false;
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      const slot = e.target.querySelector<HTMLElement>(".sd-carriers");
      if (!slot) continue;
      if (e.isIntersecting && slot.isConnected) visible.add(slot);
      else visible.delete(slot);
    }
    void refresh();
  }, { rootMargin: "300px" });

  function reset() {
    epoch++;
    observer.disconnect();
    visible.clear();
  }
  return {
    track(root: HTMLElement) {
      reset();
      for (const card of root.querySelectorAll(".sd-srv-card")) observer.observe(card);
    },
    refresh, reset,
  };
}
