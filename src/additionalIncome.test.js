import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { additionalIncomeAtAge, isConfiguredIncome, mergeAdditionalIncome, incomeChartTotal, incomeAgeTicks } from "./additionalIncome.js";

const source = (patch = {}) => ({ id: "source-1", name: "Verhuur", monthlyAmount: 1300, taxBasis: "gross", fromAge: 30, toAge: "", ...patch });
const baseRows = Array.from({ length: 61 }, (_, index) => ({ age: 28 + index, aow: index >= 40 ? 10000 : 0, cfk: 2000, vrij: 3000, pensioen: 4000 }));

test("monthly income is annualised without tax conversion, starting at athlete age", () => {
  assert.equal(additionalIncomeAtAge([source()], 29).additionalGross, 0);
  const atStart = additionalIncomeAtAge([source()], 30);
  assert.equal(atStart.additionalGross, 15600);
  assert.equal(atStart.additionalNet, 0);
  assert.deepEqual(atStart.additionalEntries, [{id:"source-1", name:"Verhuur", taxBasis:"gross", annualAmount:15600}]);
  assert.equal(additionalIncomeAtAge([source({taxBasis:"net"})], 30).additionalNet, 15600);
});

test("end age is inclusive; leaving it blank keeps income running", () => {
  const bounded = source({toAge:32});
  assert.equal(additionalIncomeAtAge([bounded], 32).additionalGross, 15600);
  assert.equal(additionalIncomeAtAge([bounded], 33).additionalGross, 0);
  assert.equal(additionalIncomeAtAge([source({toAge:30})], 30).additionalGross, 15600);
  assert.equal(additionalIncomeAtAge([source()], 88).additionalGross, 15600);
});

test("overlapping sources preserve their names and gross/net classification", () => {
  const sources = [source(), source({id:"source-2", name:"Dividend", monthlyAmount:500, taxBasis:"net", fromAge:32, toAge:40})];
  const point = additionalIncomeAtAge(sources, 32);
  assert.equal(point.additionalGross, 15600);
  assert.equal(point.additionalNet, 6000);
  assert.equal(point.additionalEntries.length, 2);
  assert.equal(incomeChartTotal({...baseRows[4], ...point}), 30600);
  assert.equal(additionalIncomeAtAge(sources.filter(row => row.id !== "source-1"),32).additionalGross, 0);
});

test("invalid or empty sources cannot produce chart values", () => {
  for (const patch of [{monthlyAmount:0},{monthlyAmount:-100},{monthlyAmount:NaN},{monthlyAmount:Infinity},
    {toAge:29},{fromAge:-1},{fromAge:121},{fromAge:30.5},{toAge:121},{taxBasis:"unknown"}]) {
    const row = source(patch);
    assert.equal(isConfiguredIncome(row), false);
    assert.deepEqual(additionalIncomeAtAge([row],30), {additionalGross:0,additionalNet:0,additionalEntries:[]});
  }
  assert.equal(additionalIncomeAtAge([source({name:"  "})],30).additionalEntries[0].name, "Inkomstenbron 1");
});

test("merging supplementary income leaves all original cash flows and dates untouched", () => {
  const before = structuredClone(baseRows);
  const merged = mergeAdditionalIncome(baseRows,[source()]);
  assert.deepEqual(baseRows,before);
  assert.equal(merged.length,baseRows.length);
  merged.forEach(({additionalGross,additionalNet,additionalEntries,...original},index) => assert.deepEqual(original,baseRows[index]));
  assert.equal(merged[2].additionalGross,15600);
  assert.equal(mergeAdditionalIncome(baseRows,[])[2].additionalGross,0);
  assert.deepEqual(mergeAdditionalIncome([], [source()]), []);
});

test("income beyond the existing horizon is shown without modifying the life or wealth timelines", () => {
  const merged = mergeAdditionalIncome(baseRows,[source({fromAge:90,toAge:95})]);
  assert.equal(merged[0].age,28);
  assert.equal(merged.at(-1).age,95);
  assert.equal(merged.at(-1).additionalGross,15600);
  assert.equal(merged.at(-1).aow,10000);
  assert.equal(merged.at(-1).cfk,0);
  assert.equal(merged.at(-1).vrij,0);
  assert.equal(merged.at(-1).pensioen,0);
  assert.equal(baseRows.at(-1).age,88);
  assert.equal(incomeAgeTicks(merged).at(-1),95);
  assert.equal(mergeAdditionalIncome(baseRows,[source({fromAge:100})]).at(-1).age,100);
});

test("additional income is isolated to the income chart; the panel is initially collapsed", () => {
  const app = readFileSync(new URL("./InvestmentCalculator.jsx",import.meta.url),"utf8");
  const panel = readFileSync(new URL("./AdditionalIncomePanel.jsx",import.meta.url),"utf8");
  assert.ok(app.includes('data={incomeChartData}'));
  assert.ok(app.includes('data={lifeline.potData}'));
  const lifeBody = app.slice(app.indexOf('const lifeline = useMemo'),app.indexOf('const lifelineTicks = useMemo'));
  assert.ok(!lifeBody.includes('additionalIncomes'));
  assert.ok(panel.includes('const [expanded, setExpanded] = useState(false)'));
  assert.ok(panel.includes('hidden={!expanded}'));
  assert.ok(panel.includes('aria-expanded={expanded}'));
  assert.ok(panel.includes('onClick={() => setExpanded(value => !value)}'));
  assert.ok(!panel.includes('if (expanded)'));
  assert.ok(app.includes('(point.additionalEntries || []).map'));
  assert.ok(app.includes('dataKey="additionalGross"'));
  assert.ok(app.includes('dataKey="additionalNet"'));
});
