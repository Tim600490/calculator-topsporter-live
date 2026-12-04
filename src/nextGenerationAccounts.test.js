import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFreeWealthAccount, projectAccount } from "./freeWealthAccounts.js";
import { createNextGenerationAccount, athleteTimelineStartAge, nextGenerationTimeline, NEXT_GENERATION_COLORS } from "./nextGenerationAccounts.js";

const source = readFileSync(new URL("./InvestmentCalculator.jsx", import.meta.url), "utf8");

test("Next Generation defaults and accounts are independent from free wealth and each other", () => {
  const first = createNextGenerationAccount();
  const second = createNextGenerationAccount(1);
  const free = createFreeWealthAccount();
  assert.equal(first.startAge, 0);
  assert.equal(first.investmentHorizon, 18);
  assert.equal(first.oneTimeExtras.length, 6);
  assert.equal(first.visibleFreeWealthPhaseCount, 1);
  assert.ok(first.oneTimeExtras.every(row => row.year === 0 && row.month === 0));
  first.oneTimeExtras[5].amount = 99999;
  first.phase6MonthlyDeposit = 100000;
  assert.equal(second.oneTimeExtras[5].amount, 0);
  assert.equal(free.oneTimeExtras[5].amount, 0);
  assert.equal(second.phase6MonthlyDeposit, 0);
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.id, free.id);
  assert.notEqual(...NEXT_GENERATION_COLORS);
});

for (const profile of ["Behouden", "Gedreven", "Ambitieus"]) {
  for (const delayed of [false, true]) {
    test(`Next Generation uses identical free-wealth calculations: ${profile}, delayed=${delayed}`, () => {
      const child = { ...createNextGenerationAccount(), profile, startAge: 5,
        investmentHorizon: 13, startAmount: 150000, startDepositsInYear2: delayed };
      for (let i = 1; i <= 6; i++) {
        child[`phase${i}MonthlyDeposit`] = i * 1000;
        child[i === 1 ? "phase1Years" : `phase${i}EndYear`] = i * 1.5;
        child.oneTimeExtras[i-1] = {amount: i * 1500, year: i, month: i};
      }
      const free = {...child, startAge: 28};
      for (const scenario of ["expected", "low", "high"]) {
        assert.deepEqual(projectAccount(child, undefined, scenario).map(({age, ...row}) => row),
          projectAccount(free, undefined, scenario).map(({age, ...row}) => row));
      }
      assert.equal(projectAccount(child).at(-1).age, 18);
      const timeline = nextGenerationTimeline([child], 28);
      assert.equal(timeline[0].age, 28);
      assert.equal(timeline.at(-1).age, 41);
      assert.equal(timeline.at(-1).nextgen, projectAccount(child).at(-1).balance);
    });
  }
}

test("child age has no impact on athlete timeline, values or horizon", () => {
  const free = [{...createFreeWealthAccount(), startAge: 28}, {...createFreeWealthAccount(1), startAge: 30}];
  const anchor = athleteTimelineStartAge(free, 29);
  assert.equal(anchor, 28);
  const child = {...createNextGenerationAccount(), startAge: 5, startAmount: 50000, investmentHorizon: 13};
  assert.deepEqual(nextGenerationTimeline([child], anchor), nextGenerationTimeline([{...child, startAge: 10}], anchor));
  const shifted = nextGenerationTimeline([child], athleteTimelineStartAge(free.map(a => ({...a, startAge:a.startAge+2})), 31));
  const original = nextGenerationTimeline([child], anchor);
  shifted.forEach((row,i) => {
    assert.equal(row.age, original[i].age+2);
    assert.equal(row.nextgen, original[i].nextgen);
  });
});

test("two funded child accounts stop separately at their own horizons and aggregate only into nextgen", () => {
  const accounts = [
    {...createNextGenerationAccount(), startAge:5, startAmount:5000, investmentHorizon:13},
    {...createNextGenerationAccount(1), startAge:2, startAmount:10000, investmentHorizon:16, profile:"Ambitieus"}
  ];
  const timeline = nextGenerationTimeline(accounts, 28);
  assert.equal(timeline[0].nextgen, 15000);
  assert.equal(timeline[13].ng1, projectAccount(accounts[0]).at(-1).balance);
  assert.equal(timeline[14].ng1, null);
  assert.equal(timeline[14].nextgen, timeline[14].ng2);
  assert.equal(timeline[16].ng2, projectAccount(accounts[1]).at(-1).balance);
  assert.ok(timeline.every(row => !("vrij" in row) && !("pensioen" in row) && !("cfk" in row)));
});

test("empty Next Generation accounts never show a baseline; start amount is deposited only once", () => {
  assert.ok(nextGenerationTimeline([createNextGenerationAccount()], 28).every(row => row.nextgen === null && row.ng1 === null && row.ng2 === null));
  const account = {...createNextGenerationAccount(), startAmount:5000000, investmentHorizon:5};
  const result = projectAccount(account).at(-1);
  assert.equal(result.initialBalance, 5000000);
  assert.equal(result.deposits, 0);
  assert.ok(Math.abs(result.balance - 5000000 * (1+.057/12)**60) < 1e-6);
});

test("shared Next Generation UI wires all six phases, child age, totals and account labels", () => {
  for (let i=4; i<=6; i++) {
    assert.ok(source.includes(`phase${i}MonthlyDeposit: phase${i}MonthlyDeposit3`));
  }
  assert.ok(source.includes('"Startleeftijd kind"'));
  assert.ok(source.includes('min={isNextGeneration ? 0 : 18} max={isNextGeneration ? 17 : 50}'));
  assert.ok(source.includes('`${panelAccount.name} · ${profile} · ${investmentHorizon} jaar · tot ${startAge + investmentHorizon} jaar`'));
  assert.ok(source.includes('nextgen: row.ng1'));
  assert.ok(source.includes('nextgen2: row.ng2'));
  assert.ok(source.includes('nextgen: nextGenerationPoint?.nextgen ?? null'));
  assert.ok(!source.includes('currentBalance += startAmount3'));
  assert.ok(!source.includes('const derivedHorizon'));
});
