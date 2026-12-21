import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("./InvestmentCalculator.jsx", import.meta.url), "utf8");
const start = source.indexOf("const formatPhaseDurationSummary =");
const end = source.indexOf("const parsePhaseDuration =", start);
assert.ok(start >= 0 && end > start);
const formatDuration = new Function(`${source.slice(start, end)}\nreturn formatPhaseDurationSummary;`)();

test("CFK duration displays whole years and remaining months with correct singular/plural", () => {
  for (const [months, expected] of [
    [0, "0 maanden"], [1, "1 maand"], [11, "11 maanden"],
    [12, "1 jaar"], [13, "1 jaar en 1 maand"], [18, "1 jaar en 6 maanden"],
    [24, "2 jaar"], [120, "10 jaar"], [121, "10 jaar en 1 maand"],
    [125, "10 jaar en 5 maanden"], [132, "11 jaar"]
  ]) {
    assert.equal(formatDuration(months / 12), expected);
  }
});

test("CFK slider retains month-based limits, values and one-month steps", () => {
  const slider = source.slice(source.indexOf('id="cfk-duration"'), source.indexOf('id="cfk-duration"') + 700);
  assert.ok(slider.includes('min={cfkDurationRange.min}'));
  assert.ok(slider.includes('max={cfkDurationRange.max}'));
  assert.ok(slider.includes('step="1"'));
  assert.ok(slider.includes('value={cfkDurationMonths}'));
  assert.ok(slider.includes('onChange={(e) => setCfkDurationMonths(Number(e.target.value))}'));
  assert.ok(slider.includes('aria-valuetext={formatPhaseDurationSummary(cfkDurationMonths / 12)}'));
  assert.ok(source.includes('const cfkDurationYears = cfkDurationMonths / 12;'));
  assert.ok(!source.includes('Uitkeringsduur (maanden)'));
  assert.ok(!source.includes('{cfkDurationMonths} mnd'));
});
