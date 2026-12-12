import test from "node:test";
import assert from "node:assert/strict";
import { monitorFleet, monitorSeries, estimate } from "../src/monitor.ts";

test("public, private and fresh nodes respect Hub visibility", () => {
  const rows = [{ id: 1, name: "Public", public: true, online: true, ipv4: "192.0.2.1", metrics: null },
    { id: 2, public: false, online: true, metrics: { cpu: 30 } }];
  const anon = monitorFleet({}, { nodes: rows }, {});
  assert.equal(anon.nodes.length, 1);
  assert.equal(anon.nodes[0].ipv4, "");
  assert.equal(anon.snapshot.data["1"], undefined);
  assert.deepEqual(anon.snapshot.online, ["1"]);
  assert.equal(monitorFleet({public_page:false}, { nodes: rows }, {}).nodes.length, 0);
  assert.equal(monitorFleet({authed:true}, {admin:true,nodes:rows}, {}).nodes.length, 2);
});
test("Hub traffic and measured loss retain their original units", () => {
  const row = { id: 1, public:true, online:true, traffic_base:1000, month_used:99,
    metrics:{ net_rx:18, net_tx:12, mem_used:123, mem_total:200, total_rx:88, total_tx:11 } };
  const { nodes, snapshot } = monitorFleet({}, { nodes:[row] }, {});
  assert.equal(nodes[0].month.base, 1000);
  assert.equal(nodes[0].month.used, 99);
  assert.equal(snapshot.data["1"].network.down, 18);
  assert.equal(snapshot.data["1"].network.up, 12);
  const data = monitorSeries({probes:{2:"电信"},loss:{2:2.5},ping:[{task_id:2,latency:null},{task_id:2,latency:0}]});
  assert.equal(data.tasks[0].windowLoss, 2.5);
  assert.deepEqual(data.ping.map(p=>p.value), [-1,0]);
});
test("uptime excludes incomplete buckets, never invents a 30-day window", () => {
  const now = 1800000000;
  const metrics = Array.from({length:25},(_,i)=>({ts:now-(24-i)*3600,minutes:i===5?30:60}));
  const data = estimate({step:3600,metrics},24,now);
  assert.equal(data.d30,null);
  assert.ok(Math.abs(data.h24-97.91667)<.001);
  assert.equal(estimate({step:3600,metrics:[]},24,now),undefined);
});
