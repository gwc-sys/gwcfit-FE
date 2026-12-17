const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const file = path.resolve(__dirname, "../../../utils/androidStepDetector.ts");
const output = ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
new Function("require", "module", "exports", output)(require, mod, mod.exports);
const { createAndroidStepDetector } = mod.exports;

test("Android fallback counts walking pulses and ignores stationary gravity", () => {
  const detector = createAndroidStepDetector();
  let steps = 0;
  let time = 1_000;
  for (let i = 0; i < 30; i += 1) {
    if (detector.sample(0, 0, 1, time)) steps += 1;
    time += 50;
  }
  assert.equal(steps, 0);

  for (let i = 0; i < 12; i += 1) {
    if (detector.sample(0.03, 0.04, 1.24, time)) steps += 1;
    time += 120;
    detector.sample(0.01, 0.02, 0.99, time);
    time += 220;
  }
  assert.ok(steps >= 10 && steps <= 12, `expected walking cadence, received ${steps}`);
});

test("Android fallback rejects implausibly fast vibration spikes", () => {
  const detector = createAndroidStepDetector();
  let steps = 0;
  for (let i = 0; i < 40; i += 1) {
    const t = 10_000 + i * 40;
    if (detector.sample(0, 0, i % 2 ? 1.3 : 0.9, t)) steps += 1;
  }
  assert.ok(steps <= 6, `vibration produced too many steps: ${steps}`);
});
