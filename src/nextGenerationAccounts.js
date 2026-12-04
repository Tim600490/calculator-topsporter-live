import { createFreeWealthAccount, projectAccount } from "./freeWealthAccounts.js";

export const NEXT_GENERATION_COLORS = ["#ffa07a", "#c96e48"];

// startAge always belongs to the child, never to the athlete's timeline.
export function createNextGenerationAccount(index = 0) {
  return {
    ...createFreeWealthAccount(index),
    id: `nextgen-${index + 1}`,
    name: `Kind ${index + 1}`,
    startAge: 0,
    investmentHorizon: 18
  };
}

export function athleteTimelineStartAge(freeAccounts, pensionStartAge) {
  return Math.min(...freeAccounts.map(account => account.startAge), pensionStartAge);
}

export function nextGenerationTimeline(accounts, athleteStartAge) {
  // Shift only the displayed age axis. Cash flows, horizon and return calculations
  // are identical to free wealth and are independent of the child's start age.
  const projections = accounts.map(account => projectAccount(account));
  const horizon = Math.max(...accounts.map(account => account.investmentHorizon));
  const funded = projections.map(rows => rows.at(-1).balance > 0);
  return Array.from({ length: horizon + 1 }, (_, year) => {
    const balances = accounts.map((account, index) =>
      funded[index] && year <= account.investmentHorizon
        ? projections[index][year].balance : null);
    return {
      age: athleteStartAge + year,
      ng1: balances[0] ?? null,
      ng2: balances[1] ?? null,
      nextgen: balances.some(value => value != null)
        ? balances.reduce((sum, value) => sum + (value ?? 0), 0) : null
    };
  });
}
