import assert from "node:assert/strict";
import { test } from "node:test";

test("the beat is clean: no clipping, no gaps, no click where it loops", async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  globalThis.document ??= { addEventListener() {} };
  const { render } = await import("../web/sound.js");
  for (const c of render(16000)) {
    let peak = 0, step = 0;
    for (let i = 0; i < c.length; i++) { assert.ok(Number.isFinite(c[i])); peak = Math.max(peak, Math.abs(c[i])); if (i) step = Math.max(step, Math.abs(c[i] - c[i - 1])); }
    assert.equal(c.length, 153600); assert.ok(peak > 0.5 && peak <= 0.81, `peak ${peak}`); assert.ok(Math.abs(c[0] - c.at(-1)) <= step, "seam");
  }
});

test("sound asks the phone to play as media, then hands the speaker back", async () => {
  const param = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime() {} }), types = [], nodes = [];
  class Ctx { state = "suspended"; currentTime = 0; async resume() { this.state = "running"; } createGain() { return { gain: param(), connect() {} }; } createBuffer() { return { copyToChannel() {} }; } createBufferSource() { const n = { connect() {}, start() {}, stop() { this.onended?.(); } }; nodes.push(n); return n; } }
  globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.document ??= { addEventListener() {} }; globalThis.window = { AudioContext: Ctx };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { audioSession: { set type(t) { types.push(t); } } } });
  const { isPlaying, startSound, stopSound } = await import("../web/sound.js");
  await Promise.all([startSound(), startSound()]); assert.ok(isPlaying()); assert.equal(nodes.length, 1); assert.deepEqual([...new Set(types)], ["playback"]);
  stopSound(); assert.equal(types.at(-1), "auto"); assert.ok(!isPlaying());
});
