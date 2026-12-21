export const ADDITIONAL_INCOME_COLORS = { gross: "#26877e", net: "#82bdb4" };
export const TAX_SYSTEM_LABELS = { box1: "Box 1", box2: "Box 2", box3: "Box 3", foreign: "Buiten NL" };

export function isConfiguredIncome(source) {
  return Number.isFinite(source.monthlyAmount) && source.monthlyAmount > 0 &&
    ["gross", "net"].includes(source.taxBasis) &&
    Object.hasOwn(TAX_SYSTEM_LABELS, source.taxSystem ?? "box3") &&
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
      taxSystem: source.taxSystem ?? "box3",
      annualAmount: source.monthlyAmount * 12
    }];
  });
  return {
    additionalGross: entries.filter(row => row.taxBasis === "gross").reduce((sum, row) => sum + row.annualAmount, 0),
    additionalNet: entries.filter(row => row.taxBasis === "net").reduce((sum, row) => sum + row.annualAmount, 0),
    additionalEntries: entries
  };
}

export function incomeTooltipRows(point) {
  const freeRows = point.freeIncomeEntries ?? [{ id: "vrij", name: "Vrij Vermogen Animo", annualAmount: point.vrij || 0, taxSystem: "box3", color: "#d2bb5d" }];
  return [
    ...freeRows.map(entry => ({ key: entry.id, label: entry.name, color: entry.color, value: entry.annualAmount, taxSystem: entry.taxSystem, taxBasis: "gross" })),
    { key: "cfk", label: "CFK", color: "#0d2a28", value: point.cfk || 0, taxSystem: "box1", taxBasis: "gross" },
    { key: "pensioen", label: "Pensioen Animo", color: "#6672a8", value: point.pensioen || 0, taxSystem: "box1", taxBasis: "gross" },
    { key: "aow", label: "AOW", color: "#c0c0c0", value: point.aow || 0, taxSystem: "box1", taxBasis: "gross" },
    { key: "nextgen", label: "Next Generation Animo", color: "#ffa07a", value: point.nextgen || 0, taxSystem: "box3", taxBasis: "gross" },
    ...(point.additionalEntries || []).map(entry => ({ key: `additional-${entry.id}`, label: entry.name, color: ADDITIONAL_INCOME_COLORS[entry.taxBasis], value: entry.annualAmount, taxSystem: entry.taxSystem, taxBasis: entry.taxBasis }))
  ].filter(row => row.value > 0);
}

export function incomeTotalsByTaxSystem(rows) {
  return Object.entries(TAX_SYSTEM_LABELS).map(([taxSystem, label]) => ({
    taxSystem, label,
    gross: rows.filter(row => row.taxSystem === taxSystem && row.taxBasis === "gross").reduce((sum, row) => sum + row.value, 0),
    net: rows.filter(row => row.taxSystem === taxSystem && row.taxBasis === "net").reduce((sum, row) => sum + row.value, 0)
  }));
}

export function incomeTaxSummary(rows) {
  const totals = incomeTotalsByTaxSystem(rows);
  const nl = totals.filter(row => row.taxSystem !== "foreign");
  const foreign = totals.find(row => row.taxSystem === "foreign");
  const subtotal = (key, label, values) => ({ taxSystem: key, label,
    gross: values.reduce((sum, row) => sum + row.gross, 0),
    net: values.reduce((sum, row) => sum + row.net, 0), separator: true });
  return [...nl, subtotal("nl", "Totaal NL", nl), foreign, subtotal("total", "Totaal", totals)];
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
