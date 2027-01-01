import assert from "node:assert/strict";
import { test } from "node:test";
import { wrapCableRun } from "./flow-cables.ts";
import { cableHalf, cableLevel, cableSize, flowDebugLine, flowNeedsFrames, flowSpeed, laneHalf, mixDrops } from "./flow-style.ts";

test("a cable carrying nothing stands still and stays thin", () => {
  assert.equal(flowSpeed(0), 0);
  assert.equal(cableLevel(0), 0);
});

test("thickness and speed grow with the watts, up to a limit", () => {
  const watts = [50, 300, 1000, 3000, 7000];
  for (let i = 1; i < watts.length; i++) {
    assert.ok(cableLevel(watts[i]) > cableLevel(watts[i - 1]), `wider at ${watts[i]} W`);
    assert.ok(flowSpeed(watts[i]) > flowSpeed(watts[i - 1]), `faster at ${watts[i]} W`);
  }
  // a car charging at 11 kW is no wider than one at 22 kW: the cable keeps within the floor
  assert.equal(cableLevel(11000), 1);
  assert.equal(cableLevel(22000), 1);
  assert.equal(flowSpeed(22000), 2.4);
});

test("the light of two sources comes by turns, as one striped cable", () => {
  assert.deepEqual(mixDrops({ solar: 0, battery: 0.5, grid: 0.5 }), ["grid", "battery", "grid", "battery"]);
  assert.equal(mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 }).filter((s) => s === "solar").length, 2);
  assert.notEqual(mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 })[0], mixDrops({ solar: 0.5, battery: 0.25, grid: 0.25 })[1]);
  assert.deepEqual(mixDrops({ solar: 1, battery: 0, grid: 0 }), ["solar", "solar", "solar", "solar"]);
});

test("a lane has room for the cable's widest place and a gap one can see, at the smallest size too", () => {
  for (const w of [20, 300, 2400, 7200, 11000]) for (const feed of [false, true]) assert.ok(2 * (laneHalf(w, feed) - cableHalf(w, feed)) * cableSize(12) >= 4, `${w} W`);
  // a small change of the power never moves a lane
  assert.equal(laneHalf(2300), laneHalf(2400));
});

test("the 3D view keeps drawing while a power-flow cable runs, unless motion is reduced", () => {
  const cable = { power: 140, mix: { solar: 0, battery: 0, grid: 1 } };
  assert.equal(flowNeedsFrames([cable], false), true);
  assert.equal(flowNeedsFrames([cable], true), false);
  assert.equal(flowNeedsFrames([{ power: 3, mix: cable.mix }], false), false, "a cable at rest");
  assert.equal(flowNeedsFrames([{ power: 2 }], false), true, "a module's line");
  assert.equal(flowNeedsFrames([], false), false);
});

test("the flow diagnostic names reduced motion and a cable clock that is not advancing", () => {
  assert.equal(
    flowDebugLine({ reduced: true, flow: false, cables: 12, time: 0, low: false, rest: false, hidden: false }),
    "flow off, reduced yes, cables 12, t 0.0, low no, rest no, hidden no",
  );
});

/** IEEE-754 binary16, the usual width of mediump. */
const f16 = (n: number) => new Float16Array([n])[0]!;

test("wrapping the cable run keeps the drops moving where mediump would freeze them", () => {
  const dist = 13.74;
  const speed = 1.2;
  const gap = 0.7;
  const phase = (time: number, wrap: boolean, half: boolean) => {
    const raw = wrap ? wrapCableRun(dist, time, speed, 0, gap) : dist - time * speed;
    const run = (half ? f16(raw) : raw) / (half ? f16(gap) : gap);
    const r = half ? f16(run) : run;
    return r - Math.floor(r);
  };
  // just after a reload the unwrapped run still moves, even in mediump
  assert.notEqual(phase(0, false, true), phase(1 / 30, false, true));
  // a wall tablet that has shown the view for a few minutes: mediump time no longer changes
  const late = 180;
  assert.equal(f16(late), f16(late + 1 / 30), "mediump seconds stand still past a couple of minutes");
  assert.equal(phase(late, false, true), phase(late + 1 / 30, false, true), "unwrapped mediump drops freeze");
  assert.notEqual(phase(late, true, true), phase(late + 1 / 30, true, true), "wrapped drops still move");
  // wrapping does not change the picture a highp GPU draws
  for (const t of [0, 0.25, 12, 180, 3600]) assert.ok(Math.abs(phase(t, true, false) - phase(t, false, false)) < 1e-9, `t=${t}`);
});
