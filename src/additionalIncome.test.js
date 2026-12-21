import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { additionalIncomeAtAge, isConfiguredIncome, mergeAdditionalIncome, incomeChartTotal, incomeAgeTicks, incomeTooltipRows, incomeTotalsByTaxSystem, incomeTaxSummary } from "./additionalIncome.js";

const source = (patch = {}) => ({ id: "source-1", name: "Verhuur", monthlyAmount: 1300, taxBasis: "gross", fromAge: 30, toAge: "", ...patch });
const baseRows = Array.from({ length: 61 }, (_, index) => ({ age: 28 + index, aow: index >= 40 ? 10000 : 0, cfk: 2000, vrij: 3000, pensioen: 4000 }));

test("monthly income is annualised without tax conversion, starting at athlete age", () => {
  assert.equal(additionalIncomeAtAge([source()], 29).additionalGross, 0);
  const atStart = additionalIncomeAtAge([source()], 30);
  assert.equal(atStart.additionalGross, 15600);
  assert.equal(atStart.additionalNet, 0);
  assert.deepEqual(atStart.additionalEntries, [{id:"source-1", name:"Verhuur", taxBasis:"gross", taxSystem:"box3", annualAmount:15600}]);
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
    {toAge:29},{fromAge:-1},{fromAge:121},{fromAge:30.5},{toAge:121},{taxBasis:"unknown"},{taxSystem:"box4"}]) {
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
  assert.ok(app.includes('incomeTooltipRows(point)'));
  assert.ok(app.includes('dataKey="additionalGross"'));
  assert.ok(app.includes('dataKey="additionalNet"'));
});

test("annual tooltip totals classify existing flows and keep gross, net and foreign income separate", () => {
  const extras = additionalIncomeAtAge([
    source({taxSystem:"box1", monthlyAmount:100}),
    source({id:"net",taxSystem:"box1",taxBasis:"net",monthlyAmount:50}),
    source({id:"dividend",taxSystem:"box2",monthlyAmount:200}),
    source({id:"rent",taxSystem:"box3",monthlyAmount:300}),
    source({id:"foreign",taxSystem:"foreign",monthlyAmount:400})
  ],30);
  const rows = incomeTooltipRows({cfk:10000,pensioen:20000,aow:15000,vrij:6000,nextgen:1000,...extras});
  assert.deepEqual(incomeTotalsByTaxSystem(rows), [
    {taxSystem:"box1",label:"Box 1",gross:46200,net:600},
    {taxSystem:"box2",label:"Box 2",gross:2400,net:0},
    {taxSystem:"box3",label:"Box 3",gross:10600,net:0},
    {taxSystem:"foreign",label:"Buiten NL",gross:4800,net:0}
  ]);
  assert.equal(rows.find(row => row.key === "vrij").taxBasis,"gross");
  assert.equal(rows.find(row => row.key === "nextgen").taxBasis,"gross");
});

test("two free accounts can belong to different boxes without counting combined income twice", () => {
  const point = { vrij:9000, freeIncomeEntries:[
    {id:"free-1",name:"BV",taxSystem:"box2",annualAmount:3000,color:"gold"},
    {id:"free-2",name:"Privé",taxSystem:"box3",annualAmount:6000,color:"gold"}
  ] };
  const before = structuredClone(point);
  const totals = incomeTotalsByTaxSystem(incomeTooltipRows(point));
  assert.equal(totals.find(row => row.taxSystem === "box2").gross,3000);
  assert.equal(totals.find(row => row.taxSystem === "box3").gross,6000);
  assert.equal(totals.reduce((sum,row) => sum + row.gross + row.net,0),9000);
  assert.deepEqual(point,before);
});

test("summary orders Dutch boxes, Dutch subtotal, foreign income and grand total; net remains separate", () => {
  const rows = [
    {taxSystem:"box1",taxBasis:"gross",value:100},
    {taxSystem:"box2",taxBasis:"gross",value:200},
    {taxSystem:"box3",taxBasis:"net",value:300},
    {taxSystem:"foreign",taxBasis:"gross",value:400},
    {taxSystem:"foreign",taxBasis:"net",value:500}
  ];
  const summary = incomeTaxSummary(rows);
  assert.deepEqual(summary.map(row => row.label),["Box 1","Box 2","Box 3","Totaal NL","Buiten NL","Totaal"]);
  assert.equal(summary[3].gross,300);
  assert.equal(summary[3].net,300);
  assert.equal(summary[5].gross,700);
  assert.equal(summary[5].net,800);
  assert.equal(summary[3].separator,true);
  assert.equal(summary[5].separator,true);
});

test("tax totals follow source end age, removal and reassignment without changing chart amounts", () => {
  const rental = source({taxSystem:"box2",toAge:30});
  const totalsAt = (sources, age) => incomeTotalsByTaxSystem(incomeTooltipRows(additionalIncomeAtAge(sources,age)));
  assert.equal(totalsAt([rental],30)[1].gross,15600);
  assert.equal(totalsAt([rental],31)[1].gross,0);
  assert.equal(totalsAt([],30)[1].gross,0);
  assert.equal(totalsAt([{...rental,taxSystem:"foreign"}],30)[3].gross,15600);
  assert.equal(incomeChartTotal(additionalIncomeAtAge([rental],30)),incomeChartTotal(additionalIncomeAtAge([{...rental,taxSystem:"foreign"}],30)));
});
