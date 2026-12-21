export const ADDITIONAL_INCOME_COLORS = { gross: "#26877e", net: "#82bdb4" };

export function isConfiguredIncome(source) {
  return Number.isFinite(source.monthlyAmount) && source.monthlyAmount > 0 &&
    ["gross", "net"].includes(source.taxBasis) &&
    Number.isInteger(source.fromAge) && source.fromAge >= 0 && source.fromAge <= 120 &&
    (source.toAge === "" || (Number.isInteger(source.toAge) && source.toAge >= source.fromAge && source.toAge <= 120));
}

export function additionalIncomeAtAge(sources, age) {
  const entries = sources.flatMap((source, index) => {
    if (!isConfiguredIncome(source) || age < source.fromAge ||
        (source.toAge !== "" && age > source.toAge)) return [];
    return [{
      id: source.id,
      name: source.name.trim() || `Inkomstenbron ${index + 1}`,
      taxBasis: source.taxBasis,
      annualAmount: source.monthlyAmount * 12
    }];
  });
  return {
    additionalGross: entries.filter(row => row.taxBasis === "gross").reduce((sum, row) => sum + row.annualAmount, 0),
    additionalNet: entries.filter(row => row.taxBasis === "net").reduce((sum, row) => sum + row.annualAmount, 0),
    additionalEntries: entries
  };
}

// Only the income chart is extended. External cash flows never become investment
// balances and never change the athlete's life chart or the existing projections.
export function mergeAdditionalIncome(baseRows, sources) {
  if (!baseRows.length) return [];
  const configured = sources.filter(isConfiguredIncome);
  const lastAge = Math.max(baseRows.at(-1).age, ...configured.map(source => source.toAge === "" ? source.fromAge : source.toAge));
  const byAge = new Map(baseRows.map(row => [row.age, row]));
  return Array.from({ length: lastAge - baseRows[0].age + 1 }, (_, index) => {
    const age = baseRows[0].age + index;
    const base = byAge.get(age) ?? { age, aow: baseRows.at(-1).aow || 0, cfk: 0, vrij: 0, pensioen: 0 };
    return { ...base, ...additionalIncomeAtAge(sources, age) };
  });
}

export function incomeChartTotal(row) {
  return ["aow", "cfk", "vrij", "pensioen", "additionalGross", "additionalNet"]
    .reduce((sum, key) => sum + (row[key] || 0), 0);
}

export function incomeAgeTicks(rows) {
  if (!rows.length) return [];
  const start = rows[0].age;
  const end = rows.at(-1).age;
  const span = end - start;
  const step = span > 40 ? 5 : span > 25 ? 4 : span > 15 ? 2 : 1;
  const ticks = [];
  for (let age = start; age <= end; age += step) ticks.push(age);
  if (ticks.at(-1) !== end) ticks.push(end);
  return ticks;
}
