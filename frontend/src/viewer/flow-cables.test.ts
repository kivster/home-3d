import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { wrapCableRun } from "./flow-cables.ts";
import { MIX_PARTS } from "./flow-style.ts";

const src = readFileSync(new URL("./flow-cables.ts", import.meta.url), "utf8");

test("the cable shader wraps the run in the vertex stage and asks for a precise clock", () => {
  assert.match(src, /uniform highp float uTime/);
  assert.match(src, /mod\(cRun\.x - \(uTime \* cRun\.z \+ cRun\.w\), cycle\)/);
  assert.match(src, new RegExp(`max\\(uGap, 0\\.001\\) \\* \\$\\{f\\(MIX_PARTS\\)\\}`));
  assert.equal(MIX_PARTS, 4);
});

test("the wrapped run stays inside one colour cycle", () => {
  for (const dist of [0, 2.75, 13.74, 40])
    for (const t of [0, 0.25, 64, 180, 3600]) {
      const w = wrapCableRun(dist, t, 1.2, 0.4, 0.7);
      assert.ok(w >= 0 && w < 0.7 * MIX_PARTS + 1e-9, `${dist} m at ${t}s → ${w}`);
    }
});
