import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./FreeWealthInput.css";
import AdditionalIncomePanel from "./AdditionalIncomePanel";
import { ADDITIONAL_INCOME_COLORS, TAX_SYSTEM_LABELS, incomeTooltipRows, incomeTaxSummary, isConfiguredIncome, mergeAdditionalIncome, incomeChartTotal, incomeAgeTicks } from "./additionalIncome.js";
import { ACCOUNT_COLORS, createFreeWealthAccount, projectAccount, accountLifeline, accountVisibleEndAge, accountGraphValue, monthlyDeposit, extraDeposit } from "./freeWealthAccounts";
import { NEXT_GENERATION_COLORS, createNextGenerationAccount, athleteTimelineStartAge, nextGenerationTimeline } from "./nextGenerationAccounts";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

const AnchoredBarTooltip = ({ point, label, left, top, formatCurrency }) => {
  if (!point) {
    return null;
  }

  const eigenInleg = (point.initialBalance || 0) + (point.deposits || 0);

  return (
    <div
      style={{
        backgroundColor: "rgba(45, 45, 45, 0.95)",
        color: "#fff",
        borderRadius: "6px",
        padding: "8px 10px",
        fontSize: "12px",
        lineHeight: "1.35",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        position: "absolute",
        left,
        top,
        transform: "translate(-50%, calc(-100% - 3px))",
        zIndex: 5,
        whiteSpace: "nowrap"
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: "4px" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px" }}>
        <span style={{ width: "8px", height: "8px", background: "#0D2A28" }} />
        <span>Eigen inleg: {formatCurrency(eigenInleg)}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <span style={{ width: "8px", height: "8px", background: "#D2BB5D" }} />
        <span>Rendement: {formatCurrency(point.interest)}</span>
      </div>
    </div>
  );
};

const AnchoredIncomeTooltip = ({ point, label, left, top, formatCurrency, expanded = false, onClose }) => {
  const closeRef = useRef(null);
  useEffect(() => {
    if (!expanded) return;
    const previousFocus = document.activeElement;
    closeRef.current?.focus();
    return () => { if (previousFocus?.isConnected) previousFocus.focus(); };
  }, [expanded]);
  if (!point) {
    return null;
  }

  const rows = incomeTooltipRows(point);
  const totals = incomeTaxSummary(rows);
  const hasNet = rows.some(row => row.taxBasis === "net");

  const content = (
    <div role={expanded ? "dialog" : "tooltip"} aria-modal={expanded || undefined}
      aria-label={`Jaarinkomsten op ${label} jaar`} className={`income-tax-tooltip${expanded ? " expanded" : ""}`}
      onKeyDown={event => {
        if (event.key === "Escape") { event.stopPropagation(); onClose?.(); }
        if (expanded && event.key === "Tab") { event.preventDefault(); closeRef.current?.focus(); }
      }}
      style={{
        backgroundColor: "rgba(45, 45, 45, 0.95)",
        color: "#fff",
        borderRadius: "6px",
        padding: expanded ? "24px" : "8px 10px",
        fontSize: expanded ? "16px" : "12px",
        lineHeight: "1.35",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        position: expanded ? "relative" : "absolute",
        left: expanded ? undefined : left,
        top: expanded ? undefined : top,
        transform: expanded ? undefined : "translate(-50%, calc(-100% - 3px))",
        zIndex: 5,
        width: expanded ? "620px" : "360px",
        maxWidth: "calc(100vw - 32px)",
        maxHeight: expanded ? "calc(100dvh - 32px)" : undefined,
        overflowY: expanded ? "auto" : undefined,
        pointerEvents: expanded ? "auto" : "none"
      }}
    >
      {expanded && <button type="button" className="income-tooltip-close" aria-label="Sluit jaarinkomsten" ref={closeRef} onClick={onClose}>×</button>}
      <div style={{ fontWeight: 700, marginBottom: "4px", paddingRight: expanded ? "36px" : 0 }}>{label} jaar · Jaarinkomsten</div>
      {rows.length === 0 ? (
        <div style={{ color: "rgba(255,255,255,0.8)" }}>Geen uitkering</div>
      ) : (
        rows.map((row) => (
          <div key={row.key} style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px" }}>
            <span style={{ width: "8px", height: "8px", flexShrink: 0, background: row.color }} />
            <span>
              {row.label}
              <span style={{ fontSize: expanded ? "13px" : "10px", opacity: 0.85 }}> · {TAX_SYSTEM_LABELS[row.taxSystem]} · {row.taxBasis === "gross" ? "bruto" : "netto"}</span>: {formatCurrency(row.value)}
            </span>
          </div>
        ))
      )}
      {rows.length > 0 && <>
        <table className="income-tax-totals">
          <caption>Jaartotalen per belastingstelsel</caption>
          <thead><tr><th scope="col">Stelsel</th><th scope="col">Bruto</th>{hasNet && <th scope="col">Netto</th>}</tr></thead>
          <tbody>{totals.map(row => <tr key={row.taxSystem} className={row.separator ? "income-tax-subtotal" : undefined}>
            <th scope="row">{row.label}</th><td>{formatCurrency(row.gross)}</td>{hasNet && <td>{formatCurrency(row.net)}</td>}
          </tr>)}</tbody>
        </table>
        <div style={{ fontSize: "10px", opacity: .8, marginTop: "6px" }}>Geldstromen volgens gekozen indeling; geen berekend belastbaar inkomen.</div>
      </>}
      {!expanded && <div style={{ fontSize: "10px", opacity: .8, marginTop: "6px" }}>Klik op de staaf om te vergroten</div>}
    </div>
  );
  return expanded ? createPortal(<div className="income-tooltip-backdrop">{content}</div>, document.body) : content;
};

const AnchoredPotTooltip = ({ point, label, left, top, formatCurrency }) => {
  if (!point) {
    return null;
  }

  const rows = [
    { key: "vrij", color: "#d2bb5d", label: "Vrij Vermogen Animo", value: point.vrij || 0, bruto: true },
    { key: "cfk", color: "#0d2a28", label: "CFK", value: point.cfk || 0, bruto: true },
    { key: "pensioen", color: "#6672a8", label: "Pensioen Animo", value: point.pensioen || 0, bruto: true },
    { key: "nextgen", color: "#ffa07a", label: "Next Generation Animo", value: point.nextgen || 0, netto: true }
  ].filter((row) => row.value > 0);

  return (
    <div
      style={{
        backgroundColor: "rgba(45, 45, 45, 0.95)",
        color: "#fff",
        borderRadius: "6px",
        padding: "8px 10px",
        fontSize: "12px",
        lineHeight: "1.35",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        position: "absolute",
        left,
        top,
        transform: "translate(-50%, calc(-100% - 3px))",
        zIndex: 5,
        whiteSpace: "nowrap"
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: "4px" }}>{label}</div>
      {rows.length === 0 ? (
        <div style={{ color: "rgba(255,255,255,0.8)" }}>Geen vermogen</div>
      ) : (
        rows.map((row) => (
          <div key={row.key} style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "2px" }}>
            <span style={{ width: "8px", height: "8px", background: row.color }} />
            <span>
              {row.label}
              {row.bruto ? <span style={{ fontSize: "10px", opacity: 0.85 }}> bruto</span> : ""}
              {row.netto ? <span style={{ fontSize: "10px", opacity: 0.85 }}> netto</span> : ""}: {formatCurrency(row.value)}
            </span>
          </div>
        ))
      )}
    </div>
  );
};

const LifelineHoverTooltip = ({
  active,
  payload,
  label,
  formatCurrency,
  zoomMode,
  activeSeriesKey,
  focusedSeriesKey,
  focusedScenarioMode,
  accountNames = [],
  nextGenerationNames = []
}) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const rawPoint = payload[0]?.payload || {};
  const seriesConfig = {
    vva: {
      color: "#d2bb5d",
      label: accountNames[0] || "Vrij Vermogen Animo",
      lowKey: "vvaLow",
      highKey: "vvaHigh",
      exampleKey: "vvaExample",
      netto: true
    },
    vva2: { color: ACCOUNT_COLORS[1], label: accountNames[1] || "Rekening 2", lowKey: "vva2Low", highKey: "vva2High", exampleKey: "vva2Example", netto: true },
    cfk: { color: "#0d2a28", label: "CFK", bruto: true },
    pensioen: {
      color: "#6672a8",
      label: "Pensioen Animo",
      lowKey: "pensioenLow",
      highKey: "pensioenHigh",
      exampleKey: "pensioenExample",
      bruto: true
    },
    nextgen: { color: NEXT_GENERATION_COLORS[0], label: `Next Generation · ${nextGenerationNames[0] || "Kind 1"}`, netto: true },
    nextgen2: { color: NEXT_GENERATION_COLORS[1], label: `Next Generation · ${nextGenerationNames[1] || "Kind 2"}`, netto: true }
  };
  const availableSeriesKeys = ["vva", "vva2", "cfk", "pensioen", "nextgen", "nextgen2"].filter((key) => (rawPoint[key] || 0) > 0);
  const selectedSeriesKey = availableSeriesKeys.includes(activeSeriesKey) ? activeSeriesKey : null;
  if (!selectedSeriesKey) {
    return null;
  }

  const series = seriesConfig[selectedSeriesKey];
  const expectedValue = rawPoint[selectedSeriesKey] || 0;
  const betterValue = series.highKey ? rawPoint[series.highKey] || expectedValue : expectedValue;
  const lowerValue = series.lowKey ? rawPoint[series.lowKey] || expectedValue : expectedValue;
  const exampleValue = series.exampleKey ? rawPoint[series.exampleKey] : null;
  const showScenarioDetails =
    zoomMode === "full" &&
    focusedSeriesKey === selectedSeriesKey &&
    Boolean(series.lowKey) &&
    Boolean(series.highKey);
  const showExampleValue = showScenarioDetails && focusedScenarioMode === "motion";

  const weekLabels = {
    1: "Maandag",
    2: "Dinsdag",
    3: "Woensdag",
    4: "Donderdag",
    5: "Vrijdag",
    6: "Zaterdag",
    7: "Zondag"
  };
  const title = zoomMode === "week" ? weekLabels[label] ?? `${label}` : `Leeftijd ${label}`;

  return (
    <div
      style={{
        backgroundColor: "rgba(45, 45, 45, 0.95)",
        color: "#fff",
        borderRadius: "6px",
        padding: "8px 10px",
        fontSize: "12px",
        lineHeight: "1.35",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
        zIndex: 5,
        whiteSpace: "nowrap"
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: "4px" }}>
        {title} · {series.label}
        {series.bruto ? <span style={{ fontSize: "10px", opacity: 0.85 }}> bruto</span> : ""}
        {series.netto ? <span style={{ fontSize: "10px", opacity: 0.85 }}> netto</span> : ""}
      </div>
      {showScenarioDetails ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}>
            <span style={{ width: "8px", height: "8px", background: series.color }} />
            <span style={{ fontSize: "12px" }}>Beter: {formatCurrency(betterValue)}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px" }}>
            <span style={{ width: "11px", height: "11px", background: series.color }} />
            <span style={{ fontSize: "14px", fontWeight: 700 }}>Verwacht: {formatCurrency(expectedValue)}</span>
          </div>
          {showExampleValue && exampleValue != null && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "3px", opacity: 0.9 }}>
              <span
                style={{
                  width: "12px",
                  height: "0",
                  borderTop: `2px dashed ${series.color}`
                }}
              />
              <span style={{ fontSize: "12px" }}>Voorbeeld verloop: {formatCurrency(exampleValue)}</span>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span style={{ width: "8px", height: "8px", background: series.color }} />
            <span style={{ fontSize: "12px" }}>Minder: {formatCurrency(lowerValue)}</span>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: "11px", height: "11px", background: series.color }} />
          <span style={{ fontSize: "14px", fontWeight: 700 }}>{formatCurrency(expectedValue)}</span>
        </div>
      )}
    </div>
  );
};

const MAX_MONTHLY_DEPOSIT = 100000;

const clampEuro = (value, min = 0, max = MAX_MONTHLY_DEPOSIT) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
};
const parseEuroInput = (value) => {
  const digitsOnly = String(value ?? "").replace(/[^\d]/g, "");
  if (!digitsOnly) {
    return 0;
  }
  return Number(digitsOnly);
};
const formatEuroInput = (value) =>
  new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 0 }).format(Number(value) || 0);

// Keep incomplete typing local; apply bounds only when an entry is committed.
const FreeWealthNumberInput = ({ value, onChange, min = 0, max, money = false, ...props }) => {
  const [draft, setDraft] = useState(null);
  const format = (number) => money ? formatEuroInput(number) : String(number);
  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      value={draft ?? format(value)}
      onChange={(event) => {
        const text = event.target.value;
        if (!(money ? /^[\d.]*$/ : /^\d*$/).test(text)) return;
        setDraft(text);
        const parsed = money ? parseEuroInput(text) : Number(text);
        if (/\d/.test(text) && parsed >= min && parsed <= max) onChange(parsed);
      }}
      onBlur={() => {
        if (draft !== null) {
          const parsed = money ? parseEuroInput(draft) : Number(draft);
          onChange(draft === "" && !money ? value : clampEuro(parsed, min, max));
          setDraft(null);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
};

const normalizeYear = (value, maxYear) => Math.min(maxYear, Math.max(1, Number(value) || 1));
const normalizeMonth = (value) => Math.min(12, Math.max(1, Number(value) || 1));
const formatPhaseDuration = (durationInYears) => {
  const totalMonths = Math.max(0, Math.round((Number(durationInYears) || 0) * 12));
  return `${Math.floor(totalMonths / 12)},${totalMonths % 12}`;
};
const formatPhaseDurationSummary = (durationInYears) => {
  const totalMonths = Math.max(0, Math.round((Number(durationInYears) || 0) * 12));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years === 0) return `${months} maand${months === 1 ? "" : "en"}`;
  if (months === 0) return `${years} jaar`;
  return `${years} jaar en ${months} maand${months === 1 ? "" : "en"}`;
};
const parsePhaseDuration = (rawValue) => {
  const match = String(rawValue).trim().match(/^(\d{1,2})(?:,(\d{1,2}))?$/);
  if (!match) {
    return null;
  }
  const years = Number(match[1]);
  const months = Number(match[2] || 0);
  return months <= 11 ? years * 12 + months : null;
};

const InvestmentCalculator = () => {
  const [freeWealthAccounts, setFreeWealthAccounts] = useState(() => [createFreeWealthAccount()]);
  const [activeFreeWealthAccount, setActiveFreeWealthAccount] = useState(0);
  const currentFreeWealthAccount = freeWealthAccounts[activeFreeWealthAccount];
  const bindAccountField = (key) => [
    currentFreeWealthAccount[key],
    (next) => setFreeWealthAccounts((accounts) => {
      const account = accounts[activeFreeWealthAccount];
      const value = typeof next === "function" ? next(account[key]) : next;
      return Object.is(account[key], value) ? accounts : accounts.map((entry, index) =>
        index === activeFreeWealthAccount ? { ...entry, [key]: value } : entry);
    })
  ];
  const chooseFreeWealthAccount = (index) => {
    setActiveFreeWealthAccount(index);
    setHoveredIndex(null);
  };
  const addFreeWealthAccount = () => {
    if (freeWealthAccounts.length >= 2) return;
    setFreeWealthAccounts((accounts) => [...accounts, createFreeWealthAccount(accounts.length)]);
    setActiveFreeWealthAccount(1);
    setActiveScenarioBandKey(null);
  };
  const accountProjections = useMemo(() => freeWealthAccounts.map((account) => {
    const expected = projectAccount(account).at(-1).balance;
    return { expected, low: projectAccount(account, undefined, "low").at(-1).balance,
      high: projectAccount(account, undefined, "high").at(-1).balance };
  }), [freeWealthAccounts]);
  const [startAmount, setStartAmount] = bindAccountField("startAmount");
  const [phase1MonthlyDeposit, setPhase1MonthlyDeposit] = bindAccountField("phase1MonthlyDeposit");
  const [phase1Years, setPhase1Years] = bindAccountField("phase1Years");
  const [phase2MonthlyDeposit, setPhase2MonthlyDeposit] = bindAccountField("phase2MonthlyDeposit");
  const [phase2EndYear, setPhase2EndYear] = bindAccountField("phase2EndYear");
  const [phase3MonthlyDeposit, setPhase3MonthlyDeposit] = bindAccountField("phase3MonthlyDeposit");
  const [phase3EndYear, setPhase3EndYear] = bindAccountField("phase3EndYear");
  const [phase4MonthlyDeposit, setPhase4MonthlyDeposit] = bindAccountField("phase4MonthlyDeposit");
  const [phase4EndYear, setPhase4EndYear] = bindAccountField("phase4EndYear");
  const [phase5MonthlyDeposit, setPhase5MonthlyDeposit] = bindAccountField("phase5MonthlyDeposit");
  const [phase5EndYear, setPhase5EndYear] = bindAccountField("phase5EndYear");
  const [phase6MonthlyDeposit, setPhase6MonthlyDeposit] = bindAccountField("phase6MonthlyDeposit");
  const [phase6EndYear, setPhase6EndYear] = bindAccountField("phase6EndYear");
  const [investmentHorizon, setInvestmentHorizon] = bindAccountField("investmentHorizon");
  const [startAge, setStartAge] = bindAccountField("startAge");
  const [pensionAccountName, setPensionAccountName] = useState("Pensioen");
  const [startAmount2, setStartAmount2] = useState(0);
  const [phase1MonthlyDeposit2, setPhase1MonthlyDeposit2] = useState(0);
  const [phase1Years2, setPhase1Years2] = useState(0);
  const [phase2MonthlyDeposit2, setPhase2MonthlyDeposit2] = useState(0);
  const [phase2EndYear2, setPhase2EndYear2] = useState(0);
  const [phase3MonthlyDeposit2, setPhase3MonthlyDeposit2] = useState(0);
  const [phase3EndYear2, setPhase3EndYear2] = useState(0);
  const [phase4MonthlyDeposit2, setPhase4MonthlyDeposit2] = useState(0);
  const [phase4EndYear2, setPhase4EndYear2] = useState(0);
  const [phase5MonthlyDeposit2, setPhase5MonthlyDeposit2] = useState(0);
  const [phase5EndYear2, setPhase5EndYear2] = useState(0);
  const [phase6MonthlyDeposit2, setPhase6MonthlyDeposit2] = useState(0);
  const [phase6EndYear2, setPhase6EndYear2] = useState(0);
  const [investmentHorizon2, setInvestmentHorizon2] = useState(20);
  const [startAge2, setStartAge2] = useState(18);
  const [nextGenerationAccounts, setNextGenerationAccounts] = useState(() => [createNextGenerationAccount()]);
  const [activeNextGenerationAccount, setActiveNextGenerationAccount] = useState(0);
  const currentNextGenerationAccount = nextGenerationAccounts[activeNextGenerationAccount];
  const bindNextGenerationField = (key) => [
    currentNextGenerationAccount[key],
    (next) => setNextGenerationAccounts((accounts) => {
      const account = accounts[activeNextGenerationAccount];
      const value = typeof next === "function" ? next(account[key]) : next;
      return Object.is(account[key], value) ? accounts : accounts.map((entry, index) =>
        index === activeNextGenerationAccount ? { ...entry, [key]: value } : entry);
    })
  ];
  const chooseNextGenerationAccount = (index) => {
    setActiveNextGenerationAccount(index);
    setHoveredIndex3(null);
  };
  const addNextGenerationAccount = () => {
    if (nextGenerationAccounts.length >= 2) return;
    setNextGenerationAccounts(accounts => [...accounts, createNextGenerationAccount(accounts.length)]);
    setActiveNextGenerationAccount(1);
    setHoveredIndex3(null);
    setActiveScenarioBandKey(null);
  };
  const nextGenerationProjections = useMemo(() => nextGenerationAccounts.map(account => ({
    expected: projectAccount(account).at(-1).balance,
    low: projectAccount(account, undefined, "low").at(-1).balance,
    high: projectAccount(account, undefined, "high").at(-1).balance
  })), [nextGenerationAccounts]);
  const [startAmount3, setStartAmount3] = bindNextGenerationField("startAmount");
  const [phase1MonthlyDeposit3, setPhase1MonthlyDeposit3] = bindNextGenerationField("phase1MonthlyDeposit");
  const [phase1Years3, setPhase1Years3] = bindNextGenerationField("phase1Years");
  const [phase2MonthlyDeposit3, setPhase2MonthlyDeposit3] = bindNextGenerationField("phase2MonthlyDeposit");
  const [phase2EndYear3, setPhase2EndYear3] = bindNextGenerationField("phase2EndYear");
  const [phase3MonthlyDeposit3, setPhase3MonthlyDeposit3] = bindNextGenerationField("phase3MonthlyDeposit");
  const [phase3EndYear3, setPhase3EndYear3] = bindNextGenerationField("phase3EndYear");
  const [investmentHorizon3, setInvestmentHorizon3] = bindNextGenerationField("investmentHorizon");
  const [startAge3, setStartAge3] = bindNextGenerationField("startAge");
  const [phase4MonthlyDeposit3, setPhase4MonthlyDeposit3] = bindNextGenerationField("phase4MonthlyDeposit");
  const [phase4EndYear3, setPhase4EndYear3] = bindNextGenerationField("phase4EndYear");
  const [phase5MonthlyDeposit3, setPhase5MonthlyDeposit3] = bindNextGenerationField("phase5MonthlyDeposit");
  const [phase5EndYear3, setPhase5EndYear3] = bindNextGenerationField("phase5EndYear");
  const [phase6MonthlyDeposit3, setPhase6MonthlyDeposit3] = bindNextGenerationField("phase6MonthlyDeposit");
  const [phase6EndYear3, setPhase6EndYear3] = bindNextGenerationField("phase6EndYear");
  const [visibleNextGenerationPhaseCount, setVisibleNextGenerationPhaseCount] = bindNextGenerationField("visibleFreeWealthPhaseCount");
  const [visibleNextGenerationExtraCount, setVisibleNextGenerationExtraCount] = bindNextGenerationField("visibleFreeWealthExtraCount");
  const [nextGenerationDurationInputs, setNextGenerationDurationInputs] = bindNextGenerationField("freeWealthDurationInputs");
  const aowAge = 68;
  const [oneTimeExtras, setOneTimeExtras] = bindAccountField("oneTimeExtras");
  const [oneTimeExtras2, setOneTimeExtras2] = useState(Array.from({ length: 6 }, () => ({ amount: 0, year: 0, month: 0 })));
  const [oneTimeExtras3, setOneTimeExtras3] = bindNextGenerationField("oneTimeExtras");
  const [startDepositsInYear2, setStartDepositsInYear2] = bindAccountField("startDepositsInYear2");
  const [startDepositsInYear22, setStartDepositsInYear22] = useState(false);
  const [startDepositsInYear23, setStartDepositsInYear23] = bindNextGenerationField("startDepositsInYear2");
  const [profile, setProfile] = bindAccountField("profile");
  const [profile2, setProfile2] = useState("Gedreven");
  const [profile3, setProfile3] = bindNextGenerationField("profile");
  const [isCalculatorExpanded, setIsCalculatorExpanded] = bindAccountField("isCalculatorExpanded");
  const [isCalculatorExpanded2, setIsCalculatorExpanded2] = useState(false);
  const [isCalculatorExpanded3, setIsCalculatorExpanded3] = bindNextGenerationField("isCalculatorExpanded");
  const [visibleFreeWealthPhaseCount, setVisibleFreeWealthPhaseCount] = bindAccountField("visibleFreeWealthPhaseCount");
  const [visibleFreeWealthExtraCount, setVisibleFreeWealthExtraCount] = bindAccountField("visibleFreeWealthExtraCount");
  const [freeWealthDurationInputs, setFreeWealthDurationInputs] = bindAccountField("freeWealthDurationInputs");
  const [isOneTimeExtrasExpanded, setIsOneTimeExtrasExpanded] = bindAccountField("isOneTimeExtrasExpanded");
  const [visiblePensionPhaseCount, setVisiblePensionPhaseCount] = useState(1);
  const [visiblePensionExtraCount, setVisiblePensionExtraCount] = useState(1);
  const [pensionDurationInputs, setPensionDurationInputs] = useState(Array(6).fill(""));
  const [isOneTimeExtrasExpanded2, setIsOneTimeExtrasExpanded2] = useState(false);
  const [lifelineZoomMode, setLifelineZoomMode] = useState("week");
  const [activeScenarioBandKey, setActiveScenarioBandKey] = useState(null);
  const [activeScenarioFocusMode, setActiveScenarioFocusMode] = useState("band");
  const [hoveredLifelineSeriesKey, setHoveredLifelineSeriesKey] = useState(null);
  const [isExamplePresetActive, setIsExamplePresetActive] = useState(false);
  const [careerPhaseStartAge, setCareerPhaseStartAge] = useState(18);
  const [careerEndAge, setCareerEndAge] = useState(35);
  const [isDraggingCareerStartAge, setIsDraggingCareerStartAge] = useState(false);
  const [isDraggingCareerEndAge, setIsDraggingCareerEndAge] = useState(false);
  const [cfkPot, setCfkPot] = useState(0);
  const [cfkReturnRate, setCfkReturnRate] = useState(2.5);
  const [cfkDurationMonths, setCfkDurationMonths] = useState(120);
  const [pensionReturnRate, setPensionReturnRate] = useState(2.5);
  const [pensionAowEnabled, setPensionAowEnabled] = useState(false);
  const [pensionYearsAbroad, setPensionYearsAbroad] = useState("");
  const [freeWealthPayouts, setFreeWealthPayouts] = bindAccountField("freeWealthPayouts");
  const [freeWealthSwitchToConservative, setFreeWealthSwitchToConservative] = bindAccountField("freeWealthSwitchToConservative");
  const [freeWealthConservativeFromYear, setFreeWealthConservativeFromYear] = bindAccountField("freeWealthConservativeFromYear");
  const [isFreeWealthInfoModalOpen, setIsFreeWealthInfoModalOpen] = useState(false);
  const [isPensionInfoModalOpen, setIsPensionInfoModalOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [hoveredIndex2, setHoveredIndex2] = useState(null);
  const [hoveredIndex3, setHoveredIndex3] = useState(null);
  const [hoveredIncomeIndex, setHoveredIncomeIndex] = useState(null);
  const [pinnedIncomeIndex, setPinnedIncomeIndex] = useState(null);
  const [additionalIncomes, setAdditionalIncomes] = useState([]);
  const [hoveredPotIndex, setHoveredPotIndex] = useState(null);
  const chartContainerRef = useRef(null);
  const chartContainerRef2 = useRef(null);
  const chartContainerRef3 = useRef(null);
  const lifelineChartContainerRef = useRef(null);
  const incomeChartContainerRef = useRef(null);
  const potChartContainerRef = useRef(null);
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
  const [chartSize2, setChartSize2] = useState({ width: 0, height: 0 });
  const [chartSize3, setChartSize3] = useState({ width: 0, height: 0 });
  const [lifelineChartSize, setLifelineChartSize] = useState({ width: 0, height: 0 });
  const [incomeChartSize, setIncomeChartSize] = useState({ width: 0, height: 0 });
  const [potChartSize, setPotChartSize] = useState({ width: 0, height: 0 });
  const subtleOverlayTextColor = "rgba(0,0,0,0.45)";
  const hasCfk = cfkPot > 0;

  // Risk profile returns (exact net annual returns)
  const riskProfiles = {
    Behouden: 0.044, // 4.4% jaarlijks netto rendement
    Gedreven: 0.057, // 5.7% jaarlijks netto rendement
    Ambitieus: 0.069 // 6.9% jaarlijks netto rendement
  };

  // Scenario returns
  const worstCaseProfiles = {
    Behouden: 0.024, // 2.4% jaarlijks netto rendement
    Gedreven: 0.032, // 3.2% jaarlijks netto rendement
    Ambitieus: 0.039 // 3.9% jaarlijks netto rendement
  };

  const bestCaseProfiles = {
    Behouden: 0.054, // 5.4% jaarlijks netto rendement
    Gedreven: 0.072, // 7.2% jaarlijks netto rendement
    Ambitieus: 0.084 // 8.4% jaarlijks netto rendement
  };

  const annualReturn = riskProfiles[profile];
  const annualReturn2 = riskProfiles[profile2];
  const annualReturn3 = riskProfiles[profile3];
  const annualReturnBehouden = riskProfiles.Behouden;
  const careerStartAge = careerPhaseStartAge;
  const cfkStartAge = careerEndAge;
  const freeWealthHorizonAge = startAge + investmentHorizon;
  const freeWealthLastPayoutAge = freeWealthPayouts.reduce(
    (max, row) => (row.amount > 0 ? Math.max(max, row.toAge) : max),
    freeWealthHorizonAge
  );
  const freeWealthVisibleEndAge = Math.max(freeWealthHorizonAge, freeWealthLastPayoutAge);
  const timelineStartAge = athleteTimelineStartAge(freeWealthAccounts, startAge2);
  const nextGenerationAthleteStartAge = timelineStartAge;
  const cfkExpectedValueAtPayoutStart = useMemo(() => {
    const cfkGrowthRate = cfkReturnRate / 100;
    const yearsToPayoutStart = Math.max(0, cfkStartAge - careerStartAge);
    return cfkPot * Math.pow(1 + cfkGrowthRate, yearsToPayoutStart);
  }, [cfkPot, cfkReturnRate, cfkStartAge, careerStartAge]);

  const cfkDurationRange = useMemo(() => {
    const amount = cfkExpectedValueAtPayoutStart;
    const ranges = [
      [0, 32249, 1, 12],
      [32249, 43000, 9, 18],
      [43000, 64500, 12, 24],
      [64500, 85999, 18, 36],
      [85999, 107501, 24, 48],
      [107501, 129000, 30, 60],
      [129000, 163531, 36, 72],
      [163531, 204417, 42, 84],
      [204417, 306624, 48, 96],
      [306624, 408832, 54, 108],
      [408832, 613249, 60, 120],
      [613249, 817665, 66, 132],
      [817665, 1022080, 72, 144],
      [1022080, 1226496, 78, 156],
      [1226496, 1430914, 84, 168],
      [1430914, 1635329, 90, 180],
      [1635329, 1839745, 96, 192],
      [1839745, 2044163, 102, 204],
      [2044163, 2452995, 108, 216],
      [2452995, Infinity, 120, 240]
    ];
    const match = ranges.find(([min, max]) => amount >= min && amount < max) || ranges[0];
    return { min: match[2], max: match[3] };
  }, [cfkExpectedValueAtPayoutStart]);

  useEffect(() => {
    setCfkDurationMonths((value) => Math.min(cfkDurationRange.max, Math.max(cfkDurationRange.min, value)));
  }, [cfkDurationRange.max, cfkDurationRange.min]);

  useEffect(() => {
    const clampYear = (value) => Math.max(0, Math.min(investmentHorizon, Math.round((Number(value) || 0) * 12) / 12));
    const nextPhase1 = clampYear(phase1Years);
    const nextPhase2 = Math.max(nextPhase1, clampYear(phase2EndYear));
    const nextPhase3 = Math.max(nextPhase2, clampYear(phase3EndYear));
    const nextPhase4 = Math.max(nextPhase3, clampYear(phase4EndYear));
    const nextPhase5 = Math.max(nextPhase4, clampYear(phase5EndYear));
    const nextPhase6 = Math.max(nextPhase5, clampYear(phase6EndYear));

    if (nextPhase1 !== phase1Years) {
      setPhase1Years(nextPhase1);
      return;
    }
    if (nextPhase2 !== phase2EndYear) {
      setPhase2EndYear(nextPhase2);
      return;
    }
    if (nextPhase3 !== phase3EndYear) {
      setPhase3EndYear(nextPhase3);
      return;
    }
    if (nextPhase4 !== phase4EndYear) {
      setPhase4EndYear(nextPhase4);
      return;
    }
    if (nextPhase5 !== phase5EndYear) {
      setPhase5EndYear(nextPhase5);
      return;
    }
    if (nextPhase6 !== phase6EndYear) {
      setPhase6EndYear(nextPhase6);
    }
  }, [phase1Years, phase2EndYear, phase3EndYear, phase4EndYear, phase5EndYear, phase6EndYear, investmentHorizon]);

  useEffect(() => {
    const ends = [phase1Years2, phase2EndYear2, phase3EndYear2, phase4EndYear2, phase5EndYear2, phase6EndYear2];
    const setters = [setPhase1Years2, setPhase2EndYear2, setPhase3EndYear2, setPhase4EndYear2, setPhase5EndYear2, setPhase6EndYear2];
    let previous = 0;
    ends.forEach((end, index) => {
      const normalized = Math.max(previous, Math.min(investmentHorizon2, Math.max(0, Number(end) || 0)));
      if (normalized !== end) setters[index](normalized);
      previous = normalized;
    });
  }, [phase1Years2, phase2EndYear2, phase3EndYear2, phase4EndYear2, phase5EndYear2, phase6EndYear2, investmentHorizon2]);

  useEffect(() => {
    const ends = [phase1Years3, phase2EndYear3, phase3EndYear3, phase4EndYear3, phase5EndYear3, phase6EndYear3];
    const setters = [setPhase1Years3, setPhase2EndYear3, setPhase3EndYear3, setPhase4EndYear3, setPhase5EndYear3, setPhase6EndYear3];
    let previous = 0;
    ends.forEach((end, index) => {
      const normalized = Math.max(previous, Math.min(investmentHorizon3, Math.max(0, Number(end) || 0)));
      if (normalized !== end) setters[index](normalized);
      previous = normalized;
    });
  }, [activeNextGenerationAccount, phase1Years3, phase2EndYear3, phase3EndYear3, phase4EndYear3, phase5EndYear3, phase6EndYear3, investmentHorizon3]);

  useEffect(() => {
    if (startAge < 18) {
      setStartAge(18);
      return;
    }
    if (startAge > 50) {
      setStartAge(50);
    }
  }, [startAge]);

  useEffect(() => {
    if (startAge2 < 18) {
      setStartAge2(18);
      return;
    }
    if (startAge2 > 50) {
      setStartAge2(50);
    }
  }, [startAge2]);

  useEffect(() => {
    setFreeWealthPayouts((prev) => {
      const next = prev.map((row) => {
        const amount = clampEuro(row.amount, 0, 5000000);
        const fromAge = Math.max(startAge, Math.round(Number(row.fromAge) || startAge));
        const toAge = Math.max(fromAge, Math.round(Number(row.toAge) || fromAge));
        return { amount, fromAge, toAge };
      });
      const changed = next.some(
        (row, idx) =>
          row.amount !== prev[idx].amount || row.fromAge !== prev[idx].fromAge || row.toAge !== prev[idx].toAge
      );
      return changed ? next : prev;
    });
  }, [startAge]);
  useEffect(() => {
    const maxYear = Math.max(1, investmentHorizon);
    setFreeWealthConservativeFromYear((prev) => {
      const normalized = Math.min(maxYear, Math.max(1, Math.round(Number(prev) || 1)));
      return normalized === prev ? prev : normalized;
    });
  }, [investmentHorizon]);

  useEffect(() => {
    setOneTimeExtras((prev) => {
      const next = prev.map((entry) => ({
        amount: clampEuro(entry.amount, 0, 5000000),
        year: entry.year === 0 && entry.month === 0 ? 0 : normalizeYear(entry.year, investmentHorizon),
        month: entry.year === 0 && entry.month === 0 ? 0 : normalizeMonth(entry.month)
      }));
      const changed = next.some(
        (entry, idx) =>
          entry.amount !== prev[idx].amount || entry.year !== prev[idx].year || entry.month !== prev[idx].month
      );
      return changed ? next : prev;
    });
  }, [investmentHorizon]);

  useEffect(() => {
    setOneTimeExtras2((prev) => {
      const next = prev.map((entry) => ({
        amount: clampEuro(entry.amount, 0, 5000000),
        year: entry.year === 0 && entry.month === 0 ? 0 : normalizeYear(entry.year, investmentHorizon2),
        month: entry.year === 0 && entry.month === 0 ? 0 : normalizeMonth(entry.month)
      }));
      const changed = next.some(
        (entry, idx) =>
          entry.amount !== prev[idx].amount || entry.year !== prev[idx].year || entry.month !== prev[idx].month
      );
      return changed ? next : prev;
    });
  }, [investmentHorizon2]);

  useEffect(() => {
    setOneTimeExtras3((prev) => {
      const next = prev.map((entry) => ({
        amount: clampEuro(entry.amount, 0, 5000000),
        year: entry.year === 0 && entry.month === 0 ? 0 : normalizeYear(entry.year, investmentHorizon3),
        month: entry.year === 0 && entry.month === 0 ? 0 : normalizeMonth(entry.month)
      }));
      const changed = next.some(
        (entry, idx) =>
          entry.amount !== prev[idx].amount || entry.year !== prev[idx].year || entry.month !== prev[idx].month
      );
      return changed ? next : prev;
    });
  }, [activeNextGenerationAccount, investmentHorizon3]);

  const getMonthlyDepositForMonth = (absoluteMonth) => {
    const monthInDepositTimeline = startDepositsInYear2 ? absoluteMonth - 12 : absoluteMonth;
    if (monthInDepositTimeline <= 0) {
      return 0;
    }

    const phase1Months = phase1Years * 12;
    const phase2Months = phase2EndYear * 12;
    const phase3Months = phase3EndYear * 12;
    const phase4Months = phase4EndYear * 12;
    const phase5Months = phase5EndYear * 12;
    const phase6Months = phase6EndYear * 12;

    if (monthInDepositTimeline <= phase1Months) {
      return phase1MonthlyDeposit;
    }
    if (monthInDepositTimeline <= phase2Months) {
      return phase2MonthlyDeposit;
    }
    if (monthInDepositTimeline <= phase3Months) {
      return phase3MonthlyDeposit;
    }
    if (monthInDepositTimeline <= phase4Months) {
      return phase4MonthlyDeposit;
    }
    if (monthInDepositTimeline <= phase5Months) {
      return phase5MonthlyDeposit;
    }
    if (monthInDepositTimeline <= phase6Months) {
      return phase6MonthlyDeposit;
    }
    return 0;
  };

  const getOneTimeExtraForMonth = (absoluteMonth) =>
    oneTimeExtras.reduce((sum, entry) => {
      if (entry.amount <= 0) {
        return sum;
      }
      const targetMonth = (entry.year - 1) * 12 + entry.month;
      return sum + (absoluteMonth === targetMonth ? entry.amount : 0);
    }, 0);

  const getMonthlyDepositForMonth2 = (absoluteMonth) => {
    const monthInDepositTimeline = startDepositsInYear22 ? absoluteMonth - 12 : absoluteMonth;
    if (monthInDepositTimeline <= 0) {
      return 0;
    }

    const phase1Months = phase1Years2 * 12;
    const phase2Months = phase2EndYear2 * 12;
    const phase3Months = phase3EndYear2 * 12;
    const phase4Months = phase4EndYear2 * 12;
    const phase5Months = phase5EndYear2 * 12;
    const phase6Months = phase6EndYear2 * 12;

    if (monthInDepositTimeline <= phase1Months) {
      return phase1MonthlyDeposit2;
    }
    if (monthInDepositTimeline <= phase2Months) {
      return phase2MonthlyDeposit2;
    }
    if (monthInDepositTimeline <= phase3Months) {
      return phase3MonthlyDeposit2;
    }
    if (monthInDepositTimeline <= phase4Months) {
      return phase4MonthlyDeposit2;
    }
    if (monthInDepositTimeline <= phase5Months) {
      return phase5MonthlyDeposit2;
    }
    if (monthInDepositTimeline <= phase6Months) {
      return phase6MonthlyDeposit2;
    }
    return 0;
  };

  const getOneTimeExtraForMonth2 = (absoluteMonth) =>
    oneTimeExtras2.reduce((sum, entry) => {
      if (entry.amount <= 0) {
        return sum;
      }
      const targetMonth = (entry.year - 1) * 12 + entry.month;
      return sum + (absoluteMonth === targetMonth ? entry.amount : 0);
    }, 0);

  const getMonthlyDepositForMonth3 = (month) => monthlyDeposit(currentNextGenerationAccount, month);
  const getOneTimeExtraForMonth3 = (month) => extraDeposit(currentNextGenerationAccount, month);

  const updateOneTimeExtra = (index, key, rawValue) => {
    setOneTimeExtras((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) {
          return entry;
        }
        if (key === "amount") {
          return { ...entry, amount: clampEuro(rawValue, 0, 5000000) };
        }
        if (key === "year") {
          return { ...entry, year: normalizeYear(rawValue, investmentHorizon) };
        }
        return { ...entry, month: normalizeMonth(rawValue) };
      })
    );
  };

  const updateOneTimeExtra2 = (index, key, rawValue) => {
    setOneTimeExtras2((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) {
          return entry;
        }
        if (key === "amount") {
          return { ...entry, amount: clampEuro(rawValue, 0, 5000000) };
        }
        if (key === "year") {
          return { ...entry, year: normalizeYear(rawValue, investmentHorizon2) };
        }
        return { ...entry, month: normalizeMonth(rawValue) };
      })
    );
  };

  const updateOneTimeExtra3 = (index, key, rawValue) => {
    setOneTimeExtras3((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) {
          return entry;
        }
        if (key === "amount") {
          return { ...entry, amount: clampEuro(rawValue, 0, 5000000) };
        }
        if (key === "year") {
          return { ...entry, year: normalizeYear(rawValue, investmentHorizon3) };
        }
        return { ...entry, month: normalizeMonth(rawValue) };
      })
    );
  };

  const updateFreeWealthPayout = (index, key, rawValue) => {
    setFreeWealthPayouts((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) {
          return row;
        }
        if (key === "amount") {
          return { ...row, amount: clampEuro(parseEuroInput(rawValue), 0, 5000000) };
        }
        if (key === "fromAge") {
          const fromAge = Math.max(startAge, Math.round(Number(rawValue) || startAge));
          return { ...row, fromAge, toAge: Math.max(fromAge, row.toAge) };
        }
        const toAge = Math.max(row.fromAge, Math.round(Number(rawValue) || row.fromAge));
        return { ...row, toAge };
      })
    );
  };

  const applyDefaultPreset = () => {
    setAdditionalIncomes([]);
    setHoveredIncomeIndex(null);
    setPinnedIncomeIndex(null);
    setCfkPot(0);
    setCfkReturnRate(2.5);
    setCfkDurationMonths(12);
    setCareerPhaseStartAge(18);
    setCareerEndAge(35);

    setStartAmount(0);
    setStartAge(18);
    setPhase1MonthlyDeposit(0);
    setPhase1Years(0);
    setPhase2MonthlyDeposit(0);
    setPhase2EndYear(0);
    setPhase3MonthlyDeposit(0);
    setPhase3EndYear(0);
    setPhase4MonthlyDeposit(0);
    setPhase4EndYear(0);
    setPhase5MonthlyDeposit(0);
    setPhase5EndYear(0);
    setPhase6MonthlyDeposit(0);
    setPhase6EndYear(0);
    setInvestmentHorizon(20);
    setProfile("Gedreven");
    setStartDepositsInYear2(false);
    setIsOneTimeExtrasExpanded(false);
    setVisibleFreeWealthPhaseCount(1);
    setVisibleFreeWealthExtraCount(1);
    setFreeWealthDurationInputs(Array(6).fill(""));
    setOneTimeExtras([
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 }
    ]);
    setFreeWealthPayouts([
      { amount: 0, fromAge: 35, toAge: 36 },
      { amount: 0, fromAge: 35, toAge: 36 },
      { amount: 0, fromAge: 35, toAge: 36 }
    ]);
    setFreeWealthSwitchToConservative(false);
    setFreeWealthConservativeFromYear(1);

    setPensionAccountName("Pensioen");
    setStartAmount2(0);
    setStartAge2(18);
    setPhase1MonthlyDeposit2(0);
    setPhase1Years2(0);
    setPhase2MonthlyDeposit2(0);
    setPhase2EndYear2(0);
    setPhase3MonthlyDeposit2(0);
    setPhase3EndYear2(0);
    setPhase4MonthlyDeposit2(0);
    setPhase4EndYear2(0);
    setPhase5MonthlyDeposit2(0);
    setPhase5EndYear2(0);
    setPhase6MonthlyDeposit2(0);
    setPhase6EndYear2(0);
    setVisiblePensionPhaseCount(1);
    setVisiblePensionExtraCount(1);
    setPensionDurationInputs(Array(6).fill(""));
    setInvestmentHorizon2(20);
    setProfile2("Gedreven");
    setStartDepositsInYear22(false);
    setIsOneTimeExtrasExpanded2(false);
    setOneTimeExtras2(Array.from({ length: 6 }, () => ({ amount: 0, year: 0, month: 0 })));
    setPensionReturnRate(2.5);
    setPensionAowEnabled(false);
    setPensionYearsAbroad("");

    setNextGenerationAccounts([createNextGenerationAccount()]);
    setActiveNextGenerationAccount(0);
    setHoveredIndex3(null);
  };

  const applyExamplePreset = () => {
    setCareerPhaseStartAge(18);
    setCareerEndAge(35);

    setCfkPot(400000);
    setCfkReturnRate(2.5);
    setCfkDurationMonths(132);

    setStartAmount(150000);
    setStartAge(28);
    setPhase1MonthlyDeposit(2500);
    setPhase1Years(7);
    setPhase2MonthlyDeposit(0);
    setPhase2EndYear(0);
    setPhase3MonthlyDeposit(0);
    setPhase3EndYear(0);
    setPhase4MonthlyDeposit(0);
    setPhase4EndYear(0);
    setPhase5MonthlyDeposit(0);
    setPhase5EndYear(0);
    setPhase6MonthlyDeposit(0);
    setPhase6EndYear(0);
    setInvestmentHorizon(40);
    setProfile("Behouden");
    setStartDepositsInYear2(false);
    setIsOneTimeExtrasExpanded(false);
    setVisibleFreeWealthPhaseCount(1);
    setVisibleFreeWealthExtraCount(1);
    setFreeWealthDurationInputs(Array(6).fill(""));
    setOneTimeExtras([
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 },
      { amount: 0, year: 0, month: 0 }
    ]);

    setFreeWealthPayouts([
      { amount: 50000, fromAge: 36, toAge: 37 },
      { amount: 55000, fromAge: 50, toAge: 66 },
      { amount: 29859, fromAge: 67, toAge: 67 }
    ]);
    setFreeWealthSwitchToConservative(false);
    setFreeWealthConservativeFromYear(1);

    setPensionAccountName("Pensioen");
    setStartAmount2(25000);
    setStartAge2(28);
    setPhase1MonthlyDeposit2(0);
    setPhase1Years2(0);
    setPhase2MonthlyDeposit2(0);
    setPhase2EndYear2(0);
    setPhase3MonthlyDeposit2(0);
    setPhase3EndYear2(0);
    setPhase4MonthlyDeposit2(0);
    setPhase4EndYear2(0);
    setPhase5MonthlyDeposit2(0);
    setPhase5EndYear2(0);
    setPhase6MonthlyDeposit2(0);
    setPhase6EndYear2(0);
    setVisiblePensionPhaseCount(1);
    setVisiblePensionExtraCount(1);
    setPensionDurationInputs(Array(6).fill(""));
    setInvestmentHorizon2(20);
    setProfile2("Gedreven");
    setStartDepositsInYear22(false);
    setIsOneTimeExtrasExpanded2(false);
    setOneTimeExtras2([
      { amount: 25000, year: 2, month: 12 },
      { amount: 0, year: 2, month: 12 },
      { amount: 0, year: 3, month: 12 },
      { amount: 0, year: 4, month: 12 },
      { amount: 0, year: 5, month: 12 },
      { amount: 0, year: 6, month: 12 }
    ]);
    setPensionReturnRate(2.5);
    setPensionAowEnabled(true);
    setPensionYearsAbroad("2");

    setNextGenerationAccounts([{
      ...createNextGenerationAccount(),
      startAge: 3, startAmount: 6500, investmentHorizon: 15,
      phase1MonthlyDeposit: 500, phase1Years: 15
    }]);
    setActiveNextGenerationAccount(0);
    setHoveredIndex3(null);
  };

  const toggleExamplePreset = () => {
    if (isExamplePresetActive) {
      applyDefaultPreset();
      setActiveScenarioBandKey(null);
      setActiveScenarioFocusMode("band");
      setIsExamplePresetActive(false);
      return;
    }
    applyExamplePreset();
    setActiveScenarioBandKey(null);
    setActiveScenarioFocusMode("band");
    setIsExamplePresetActive(true);
  };

  const calculationData = useMemo(() => {
    const data = [];
    let currentBalance = startAmount;
    let totalExtraDeposits = 0;

    const monthlyReturn = annualReturn / 12; // Maandelijks rendement

    for (let year = 1; year <= investmentHorizon; year++) {
      // Start van het jaar
      const yearStartBalance = currentBalance;

      // Voor elke maand in het jaar
      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth(currentMonth);

        // Rendement over huidige saldo
        currentBalance = currentBalance * (1 + monthlyReturn);

        // Maandelijkse storting aan het einde van de maand
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
        totalExtraDeposits += activeDeposit + oneTimeExtra;
      }

      const totalDeposits = startAmount + totalExtraDeposits;
      const accruedInterest = currentBalance - totalDeposits;

      data.push({
        year,
        balance: currentBalance,
        deposits: totalExtraDeposits, // All extra deposits, excluding start amount
        interest: accruedInterest,
        initialBalance: startAmount,
        yearStartBalance
      });
    }

    return data;
  }, [
    startAmount,
    phase1MonthlyDeposit,
    phase1Years,
    phase2MonthlyDeposit,
    phase2EndYear,
    phase3MonthlyDeposit,
    phase3EndYear,
    phase4MonthlyDeposit,
    phase4EndYear,
    phase5MonthlyDeposit,
    phase5EndYear,
    phase6MonthlyDeposit,
    phase6EndYear,
    oneTimeExtras,
    startDepositsInYear2,
    investmentHorizon,
    annualReturn
  ]);

  const finalBalance = calculationData[calculationData.length - 1]?.balance || 0;
  const freeWealthPeriodicContributionTotal = useMemo(() => {
    let total = 0;
    const totalMonths = investmentHorizon * 12;
    for (let month = 1; month <= totalMonths; month++) {
      total += getMonthlyDepositForMonth(month);
    }
    return total;
  }, [
    investmentHorizon,
    phase1MonthlyDeposit,
    phase1Years,
    phase2MonthlyDeposit,
    phase2EndYear,
    phase3MonthlyDeposit,
    phase3EndYear,
    phase4MonthlyDeposit,
    phase4EndYear,
    phase5MonthlyDeposit,
    phase5EndYear,
    phase6MonthlyDeposit,
    phase6EndYear,
    startDepositsInYear2
  ]);
  const freeWealthOneTimeContributionTotal = useMemo(() => {
    const totalMonths = investmentHorizon * 12;
    return oneTimeExtras.reduce((sum, entry) => {
      if ((entry.amount || 0) <= 0) {
        return sum;
      }
      const targetMonth = (entry.year - 1) * 12 + entry.month;
      return targetMonth >= 1 && targetMonth <= totalMonths ? sum + entry.amount : sum;
    }, 0);
  }, [investmentHorizon, oneTimeExtras]);
  const freeWealthOwnContributionTotal =
    startAmount + freeWealthPeriodicContributionTotal + freeWealthOneTimeContributionTotal;
  const freeWealthReturnAmount = finalBalance - freeWealthOwnContributionTotal;
  const freeWealthSavingsBalance = useMemo(() => {
    const annualSavingsRate = 0.015;
    const monthlySavingsRate = annualSavingsRate / 12;
    const totalMonths = investmentHorizon * 12;
    let balance = startAmount;

    for (let month = 1; month <= totalMonths; month++) {
      const activeDeposit = getMonthlyDepositForMonth(month);
      const oneTimeExtra = getOneTimeExtraForMonth(month);
      balance = balance * (1 + monthlySavingsRate);
      balance += activeDeposit + oneTimeExtra;
    }

    return balance;
  }, [
    investmentHorizon,
    startAmount,
    phase1MonthlyDeposit,
    phase1Years,
    phase2MonthlyDeposit,
    phase2EndYear,
    phase3MonthlyDeposit,
    phase3EndYear,
    phase4MonthlyDeposit,
    phase4EndYear,
    phase5MonthlyDeposit,
    phase5EndYear,
    phase6MonthlyDeposit,
    phase6EndYear,
    oneTimeExtras,
    startDepositsInYear2
  ]);
  const freeWealthSavingsReturnAmount = freeWealthSavingsBalance - freeWealthOwnContributionTotal;
  const freeWealthAnimoReturnPct =
    freeWealthOwnContributionTotal > 0 ? (freeWealthReturnAmount / freeWealthOwnContributionTotal) * 100 : 0;
  const freeWealthSavingsReturnPct =
    freeWealthOwnContributionTotal > 0 ? (freeWealthSavingsReturnAmount / freeWealthOwnContributionTotal) * 100 : 0;
  const freeWealthExtraVsSavings = finalBalance - freeWealthSavingsBalance;

  const calculationData2 = useMemo(() => {
    const data = [];
    let currentBalance = startAmount2;
    let totalExtraDeposits = 0;

    const monthlyReturn = annualReturn2 / 12;

    for (let year = 1; year <= investmentHorizon2; year++) {
      const yearStartBalance = currentBalance;

      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth2(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth2(currentMonth);

        currentBalance = currentBalance * (1 + monthlyReturn);
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
        totalExtraDeposits += activeDeposit + oneTimeExtra;
      }

      const totalDeposits = startAmount2 + totalExtraDeposits;
      const accruedInterest = currentBalance - totalDeposits;

      data.push({
        year,
        balance: currentBalance,
        deposits: totalExtraDeposits,
        interest: accruedInterest,
        initialBalance: startAmount2,
        yearStartBalance
      });
    }

    return data;
  }, [
    startAmount2,
    phase1MonthlyDeposit2,
    phase1Years2,
    phase2MonthlyDeposit2,
    phase2EndYear2,
    phase3MonthlyDeposit2,
    phase3EndYear2,
    phase4MonthlyDeposit2,
    phase4EndYear2,
    phase5MonthlyDeposit2,
    phase5EndYear2,
    phase6MonthlyDeposit2,
    phase6EndYear2,
    oneTimeExtras2,
    startDepositsInYear22,
    investmentHorizon2,
    annualReturn2
  ]);

  const finalBalance2 = calculationData2[calculationData2.length - 1]?.balance || 0;
  const pensionPeriodicContributionTotal = useMemo(() => {
    let total = 0;
    const totalMonths = investmentHorizon2 * 12;
    for (let month = 1; month <= totalMonths; month++) {
      total += getMonthlyDepositForMonth2(month);
    }
    return total;
  }, [
    investmentHorizon2,
    phase1MonthlyDeposit2,
    phase1Years2,
    phase2MonthlyDeposit2,
    phase2EndYear2,
    phase3MonthlyDeposit2,
    phase3EndYear2,
    phase4MonthlyDeposit2,
    phase4EndYear2,
    phase5MonthlyDeposit2,
    phase5EndYear2,
    phase6MonthlyDeposit2,
    phase6EndYear2,
    startDepositsInYear22
  ]);
  const pensionOneTimeContributionTotal = useMemo(() => {
    const totalMonths = investmentHorizon2 * 12;
    return oneTimeExtras2.reduce((sum, entry) => {
      if ((entry.amount || 0) <= 0) {
        return sum;
      }
      const targetMonth = (entry.year - 1) * 12 + entry.month;
      return targetMonth >= 1 && targetMonth <= totalMonths ? sum + entry.amount : sum;
    }, 0);
  }, [investmentHorizon2, oneTimeExtras2]);
  const pensionTaxRefundOnOneTimeContributions = useMemo(() => {
    const totalMonths = investmentHorizon2 * 12;
    return oneTimeExtras2.reduce((sum, entry) => {
      const amount = entry.amount || 0;
      if (amount <= 0) {
        return sum;
      }
      const targetMonth = (entry.year - 1) * 12 + entry.month;
      if (targetMonth < 1 || targetMonth > totalMonths) {
        return sum;
      }
      const refundRate = amount > 17700 ? 0.495 : 0.37;
      return sum + amount * refundRate;
    }, 0);
  }, [investmentHorizon2, oneTimeExtras2]);
  const pensionGrossContributionTotal = startAmount2 + pensionPeriodicContributionTotal + pensionOneTimeContributionTotal;
  const pensionNetOwnContributionTotal = pensionGrossContributionTotal - pensionTaxRefundOnOneTimeContributions;

  const calculationData3 = useMemo(
    () => projectAccount(currentNextGenerationAccount).slice(1),
    [currentNextGenerationAccount]
  );

  const finalBalance3 = calculationData3[calculationData3.length - 1]?.balance || 0;

  useEffect(() => {
    const updateSize = () => {
      if (!chartContainerRef.current) {
        return;
      }
      setChartSize({
        width: chartContainerRef.current.clientWidth,
        height: chartContainerRef.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (!potChartContainerRef.current) {
        return;
      }
      setPotChartSize({
        width: potChartContainerRef.current.clientWidth,
        height: potChartContainerRef.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (!chartContainerRef2.current) {
        return;
      }
      setChartSize2({
        width: chartContainerRef2.current.clientWidth,
        height: chartContainerRef2.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (!chartContainerRef3.current) {
        return;
      }
      setChartSize3({
        width: chartContainerRef3.current.clientWidth,
        height: chartContainerRef3.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (!lifelineChartContainerRef.current) {
        return;
      }
      setLifelineChartSize({
        width: lifelineChartContainerRef.current.clientWidth,
        height: lifelineChartContainerRef.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const updateSize = () => {
      if (!incomeChartContainerRef.current) {
        return;
      }
      setIncomeChartSize({
        width: incomeChartContainerRef.current.clientWidth,
        height: incomeChartContainerRef.current.clientHeight
      });
    };

    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  useEffect(() => {
    const minCareerEnd = careerStartAge + 1;
    const maxCareerEnd = 50;
    setCareerEndAge((prev) => Math.min(maxCareerEnd, Math.max(minCareerEnd, prev)));
  }, [careerStartAge]);

  useEffect(() => {
    const minCareerStart = 18;
    const maxCareerStart = Math.max(minCareerStart, careerEndAge - 1);
    setCareerPhaseStartAge((prev) => Math.min(maxCareerStart, Math.max(minCareerStart, prev)));
  }, [careerEndAge]);

  // Calculate worst case scenario
  const calculateWorstCase = () => {
    let currentBalance = startAmount;
    const monthlyReturn = worstCaseProfiles[profile] / 12;

    for (let year = 1; year <= investmentHorizon; year++) {
      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth(currentMonth);

        currentBalance = currentBalance * (1 + monthlyReturn);
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
      }
    }
    return currentBalance;
  };

  // Calculate best case scenario
  const calculateBestCase = () => {
    let currentBalance = startAmount;
    const monthlyReturn = bestCaseProfiles[profile] / 12;

    for (let year = 1; year <= investmentHorizon; year++) {
      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth(currentMonth);

        currentBalance = currentBalance * (1 + monthlyReturn);
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
      }
    }
    return currentBalance;
  };

  const worstCaseBalance = calculateWorstCase();
  const bestCaseBalance = calculateBestCase();

  const calculateWorstCase2 = () => {
    let currentBalance = startAmount2;
    const monthlyReturn = worstCaseProfiles[profile2] / 12;

    for (let year = 1; year <= investmentHorizon2; year++) {
      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth2(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth2(currentMonth);

        currentBalance = currentBalance * (1 + monthlyReturn);
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
      }
    }
    return currentBalance;
  };

  const calculateBestCase2 = () => {
    let currentBalance = startAmount2;
    const monthlyReturn = bestCaseProfiles[profile2] / 12;

    for (let year = 1; year <= investmentHorizon2; year++) {
      for (let month = 1; month <= 12; month++) {
        const currentMonth = (year - 1) * 12 + month;
        const activeDeposit = getMonthlyDepositForMonth2(currentMonth);
        const oneTimeExtra = getOneTimeExtraForMonth2(currentMonth);

        currentBalance = currentBalance * (1 + monthlyReturn);
        currentBalance += activeDeposit;
        currentBalance += oneTimeExtra;
      }
    }
    return currentBalance;
  };

  const worstCaseBalance2 = calculateWorstCase2();
  const bestCaseBalance2 = calculateBestCase2();

  const worstCaseBalance3 = nextGenerationProjections[activeNextGenerationAccount].low;
  const bestCaseBalance3 = nextGenerationProjections[activeNextGenerationAccount].high;

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("nl-NL", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatCurrencyShort = (amount) => {
    if (amount >= 1000000) {
      return `€${(amount / 1000000).toFixed(1)}M`;
    }
    if (amount >= 1000) {
      return `€${(amount / 1000).toFixed(0)}K`;
    }
    return formatCurrency(amount);
  };
  const formatPercentOneDecimal = (value) => `${(Number(value) || 0).toFixed(1).replace(".", ",")}%`;

  const isDesktop = window.innerWidth >= 1024;
  const hoveredPoint = hoveredIndex != null ? calculationData[hoveredIndex] : null;
  const hoveredPoint2 = hoveredIndex2 != null ? calculationData2[hoveredIndex2] : null;
  const hoveredPoint3 = hoveredIndex3 != null ? calculationData3[hoveredIndex3] : null;

  const tooltipAnchor = useMemo(() => {
    if (!hoveredPoint || !chartSize.width || !chartSize.height || calculationData.length === 0) {
      return null;
    }

    const margin = { top: 20, right: 30, left: 20, bottom: 40 };
    const yAxisWidth = 70;
    const plotWidth = chartSize.width - margin.left - margin.right - yAxisWidth;
    const plotHeight = chartSize.height - margin.top - margin.bottom;
    if (plotWidth <= 0 || plotHeight <= 0) {
      return null;
    }

    const step = plotWidth / calculationData.length;
    const left = margin.left + yAxisWidth + step * hoveredIndex + step / 2;
    const maxTotal = Math.max(
      ...calculationData.map((row) => row.initialBalance + row.deposits + Math.max(0, row.interest)),
      1
    );
    const total = hoveredPoint.initialBalance + hoveredPoint.deposits + Math.max(0, hoveredPoint.interest);
    const top = margin.top + (1 - total / maxTotal) * plotHeight;

    return { left, top };
  }, [calculationData, chartSize.height, chartSize.width, hoveredIndex, hoveredPoint]);

  const tooltipAnchor2 = useMemo(() => {
    if (!hoveredPoint2 || !chartSize2.width || !chartSize2.height || calculationData2.length === 0) {
      return null;
    }

    const margin = { top: 20, right: 30, left: 20, bottom: 40 };
    const yAxisWidth = 70;
    const plotWidth = chartSize2.width - margin.left - margin.right - yAxisWidth;
    const plotHeight = chartSize2.height - margin.top - margin.bottom;
    if (plotWidth <= 0 || plotHeight <= 0) {
      return null;
    }

    const step = plotWidth / calculationData2.length;
    const left = margin.left + yAxisWidth + step * hoveredIndex2 + step / 2;
    const maxTotal = Math.max(
      ...calculationData2.map((row) => row.initialBalance + row.deposits + Math.max(0, row.interest)),
      1
    );
    const total = hoveredPoint2.initialBalance + hoveredPoint2.deposits + Math.max(0, hoveredPoint2.interest);
    const top = margin.top + (1 - total / maxTotal) * plotHeight;

    return { left, top };
  }, [calculationData2, chartSize2.height, chartSize2.width, hoveredIndex2, hoveredPoint2]);

  const tooltipAnchor3 = useMemo(() => {
    if (!hoveredPoint3 || !chartSize3.width || !chartSize3.height || calculationData3.length === 0) {
      return null;
    }

    const margin = { top: 20, right: 30, left: 20, bottom: 40 };
    const yAxisWidth = 70;
    const plotWidth = chartSize3.width - margin.left - margin.right - yAxisWidth;
    const plotHeight = chartSize3.height - margin.top - margin.bottom;
    if (plotWidth <= 0 || plotHeight <= 0) {
      return null;
    }

    const step = plotWidth / calculationData3.length;
    const left = margin.left + yAxisWidth + step * hoveredIndex3 + step / 2;
    const maxTotal = Math.max(
      ...calculationData3.map((row) => row.initialBalance + row.deposits + Math.max(0, row.interest)),
      1
    );
    const total = hoveredPoint3.initialBalance + hoveredPoint3.deposits + Math.max(0, hoveredPoint3.interest);
    const top = margin.top + (1 - total / maxTotal) * plotHeight;

    return { left, top };
  }, [calculationData3, chartSize3.height, chartSize3.width, hoveredIndex3, hoveredPoint3]);
  const barYearTicks = useMemo(() => {
    const horizon = Math.max(1, investmentHorizon);
    let step = 1;
    if (horizon > 40) {
      step = 5;
    } else if (horizon > 30) {
      step = 4;
    } else if (horizon > 20) {
      step = 2;
    }
    const ticks = [];
    for (let year = 1; year <= horizon; year += step) {
      ticks.push(year);
    }
    if (ticks[ticks.length - 1] !== horizon) {
      ticks.push(horizon);
    }
    return ticks;
  }, [investmentHorizon]);

  const barYearTicks2 = useMemo(() => {
    const horizon = Math.max(1, investmentHorizon2);
    let step = 1;
    if (horizon > 40) {
      step = 5;
    } else if (horizon > 30) {
      step = 4;
    } else if (horizon > 20) {
      step = 2;
    }
    const ticks = [];
    for (let year = 1; year <= horizon; year += step) {
      ticks.push(year);
    }
    if (ticks[ticks.length - 1] !== horizon) {
      ticks.push(horizon);
    }
    return ticks;
  }, [investmentHorizon2]);

  const barYearTicks3 = useMemo(() => {
    const horizon = Math.max(1, investmentHorizon3);
    let step = 1;
    if (horizon > 40) {
      step = 5;
    } else if (horizon > 30) {
      step = 4;
    } else if (horizon > 20) {
      step = 2;
    }
    const ticks = [];
    for (let year = 1; year <= horizon; year += step) {
      ticks.push(year);
    }
    if (ticks[ticks.length - 1] !== horizon) {
      ticks.push(horizon);
    }
    return ticks;
  }, [investmentHorizon3]);

  const showcaseGraph = useMemo(() => {
    const halfYearMonths = Array.from({ length: 17 }, (_, i) => i * 6); // 2017.0 -> 2025.0
    const shapeReference = [100, 134, 150, 136, 160, 188, 212, 136, 266, 246, 232, 268, 360, 434, 400, 418, 430];
    const monthlyReturn = annualReturn / 12;

    let balance = startAmount;
    let totalExtraDeposits = 0;
    const stateByMonth = { 0: { balance: startAmount, totalExtraDeposits: 0 } };
    const checkpointSet = new Set(halfYearMonths);

    for (let month = 1; month <= 96; month++) {
      const monthlyDeposit = getMonthlyDepositForMonth(month);
      const oneTimeExtraThisMonth = getOneTimeExtraForMonth(month);

      balance = balance * (1 + monthlyReturn);
      balance += monthlyDeposit + oneTimeExtraThisMonth;
      totalExtraDeposits += monthlyDeposit + oneTimeExtraThisMonth;

      if (checkpointSet.has(month)) {
        stateByMonth[month] = { balance, totalExtraDeposits };
      }
    }

    const startRef = shapeReference[0];
    const endRef = shapeReference[shapeReference.length - 1];
    const rangeRef = endRef - startRef || 1;
    const firstBalance = stateByMonth[0].balance;
    const lastBalance = stateByMonth[96]?.balance ?? balance;

    const data = halfYearMonths.map((month, index) => {
      const norm = (shapeReference[index] - startRef) / rangeRef;
      const shapedBalance = firstBalance + norm * (lastBalance - firstBalance);
      const year = 2017 + month / 12;
      return { yearValue: year, balance: shapedBalance };
    });

    const finalBalanceShowcase = data[data.length - 1]?.balance ?? lastBalance;
    const ownContribution = startAmount + (stateByMonth[96]?.totalExtraDeposits ?? totalExtraDeposits);
    const totalReturn = finalBalanceShowcase - ownContribution;
    const avgMonthlyContribution = (stateByMonth[96]?.totalExtraDeposits ?? totalExtraDeposits) / 96;

    return {
      data,
      finalBalanceShowcase,
      totalReturn,
      ownContribution,
      avgMonthlyContribution
    };
  }, [
    annualReturn,
    oneTimeExtras,
    phase1MonthlyDeposit,
    phase1Years,
    phase2MonthlyDeposit,
    phase2EndYear,
    phase3MonthlyDeposit,
    phase3EndYear,
    phase4MonthlyDeposit,
    phase4EndYear,
    phase5MonthlyDeposit,
    phase5EndYear,
    phase6MonthlyDeposit,
    phase6EndYear,
    startAmount,
    startDepositsInYear2
  ]);

  const lifeline = useMemo(() => {
    const careerEndValue =
      calculationData[Math.max(0, Math.min(calculationData.length - 1, careerEndAge - startAge - 1))]?.balance ??
      startAmount;
    const cfkDurationYears = cfkDurationMonths / 12;
    const cfkGrowthRate = cfkReturnRate / 100;
    const cfkYearsToPayoutStart = Math.max(0, cfkStartAge - careerStartAge);
    const cfkBalanceAtCareerEnd = cfkPot * Math.pow(1 + cfkGrowthRate, Math.max(0, careerEndAge - careerStartAge));
    const cfkBalanceAtPayoutStart = cfkPot * Math.pow(1 + cfkGrowthRate, cfkYearsToPayoutStart);
    const getAnnualAnnuityPayout = (capital, years, annualGrowthRate) => {
      if (capital <= 0 || years <= 0) {
        return 0;
      }
      if (annualGrowthRate === 0) {
        return capital / years;
      }
      const discountFactor = 1 - Math.pow(1 + annualGrowthRate, -years);
      if (discountFactor <= 0) {
        return capital / years;
      }
      return (capital * annualGrowthRate) / discountFactor;
    };
    const cfkAnnualPayout = getAnnualAnnuityPayout(cfkBalanceAtPayoutStart, cfkDurationYears, cfkGrowthRate);
    const cfkPayoutEndAge = cfkStartAge + cfkDurationYears;

    const getPensionBalanceAtAge = (age) => {
      if (age < startAge2) {
        return 0;
      }
      let balance = startAmount2;
      const months = (age - startAge2) * 12;
      for (let month = 1; month <= months; month++) {
        const withinCalculatorHorizon = month <= investmentHorizon2 * 12;
        const activeDeposit = withinCalculatorHorizon ? getMonthlyDepositForMonth2(month) : 0;
        const oneTimeExtra = withinCalculatorHorizon ? getOneTimeExtraForMonth2(month) : 0;
        balance = balance * (1 + annualReturn2 / 12);
        balance += activeDeposit + oneTimeExtra;
      }
      return Math.max(0, balance);
    };
    const pensionCapitalAtAow = getPensionBalanceAtAge(aowAge);
    const pensionPayoutGrowthRate = pensionReturnRate / 100;
    const pensionMaxAnnualGross = 27192; // 2026 grensbedrag
    const getAnnuityAnnualPayout = (capital, years, annualGrowthRate) => {
      if (capital <= 0 || years <= 0) {
        return 0;
      }
      if (annualGrowthRate === 0) {
        return capital / years;
      }
      const discountFactor = 1 - Math.pow(1 + annualGrowthRate, -years);
      if (discountFactor <= 0) {
        return capital / years;
      }
      return (capital * annualGrowthRate) / discountFactor;
    };

    const getPensionPayoutPlan = (capital, annualGrowthRate, maxAnnualGross) => {
      if (capital <= 0) {
        return { years: 0, annualPayout: 0, route: "none" };
      }

      // Korte route: 5 t/m 19 jaar, alleen toegestaan als annuïtaire jaaruitkering <= fiscale grens.
      for (let years = 5; years < 20; years++) {
        const annuityPayout = getAnnuityAnnualPayout(capital, years, annualGrowthRate);
        if (annuityPayout <= maxAnnualGross) {
          return { years, annualPayout: annuityPayout, route: "short" };
        }
      }

      // Lange route: 20 jaar, zonder jaarlijkse grens op 27.192.
      return {
        years: 20,
        annualPayout: getAnnuityAnnualPayout(capital, 20, annualGrowthRate),
        route: "long"
      };
    };

    const pensionPlan = getPensionPayoutPlan(
      pensionCapitalAtAow,
      pensionPayoutGrowthRate,
      pensionMaxAnnualGross
    );
    const pensionPayoutYears = pensionPlan.years;
    const pensionAnnualPayout = pensionPlan.annualPayout;
    const aowAnnualGross = 14380;
    const yearsAbroad = Math.max(0, Math.floor(Number(pensionYearsAbroad) || 0));
    const aowReductionFactor = Math.max(0, 1 - yearsAbroad * 0.02);
    const aowAnnualIncome = pensionAowEnabled ? Math.round(aowAnnualGross * aowReductionFactor) : 0;

    // Each free-wealth account is simulated independently below.
    let pensionBalance = 0;
    let pensionBalanceDuringPayout = pensionCapitalAtAow;
    const freeWealthEndAge = Math.max(...freeWealthAccounts.map(accountVisibleEndAge));
    const nextGenerationHorizonAge = nextGenerationAthleteStartAge + Math.max(...nextGenerationAccounts.map(account => account.investmentHorizon));
    const maxPayoutToAge = freeWealthPayouts.reduce(
      (max, row) => (row.amount > 0 ? Math.max(max, row.toAge) : max),
      startAge
    );

    const maxAge = Math.ceil(
      Math.max(
        cfkPayoutEndAge,
        maxPayoutToAge + 5,
        ...freeWealthAccounts.map((account) => Math.max(
          account.startAge + account.investmentHorizon + 1,
          ...account.freeWealthPayouts.map((row) => row.amount > 0 ? row.toAge + 5 : account.startAge + 5)
        )),
        startAge + investmentHorizon + 1,
        nextGenerationHorizonAge + 1,
        aowAge + pensionPayoutYears,
        aowAge + 1,
        careerEndAge + 1,
        88
      )
    );

    const incomeData = [];
    const potData = [];
    const nextGenerationByAge = new Map(nextGenerationTimeline(nextGenerationAccounts, nextGenerationAthleteStartAge).map(row => [row.age, row]));
    const freeAccountTimelines = freeWealthAccounts.map((account) =>
      new Map(accountLifeline(account, maxAge).map((row) => [row.age, row])));

    const cfkYearStartBalanceByAge = new Map();
    const cfkYearIncomeByAge = new Map();
    let cfkSimBalance = cfkPot;

    for (let age = careerStartAge; age <= maxAge; age++) {
      cfkYearStartBalanceByAge.set(age, cfkSimBalance);
      let yearIncome = 0;
      let nextBalance = cfkSimBalance;
      const intervalStart = age;
      const intervalEnd = age + 1;

      const prePayoutFraction = Math.max(0, Math.min(intervalEnd, cfkStartAge) - intervalStart);
      if (prePayoutFraction > 0) {
        nextBalance = nextBalance * Math.pow(1 + cfkGrowthRate, prePayoutFraction);
      }

      const payoutStartInInterval = Math.max(intervalStart, cfkStartAge);
      const payoutEndInInterval = Math.min(intervalEnd, cfkPayoutEndAge);
      const payoutFraction = Math.max(0, payoutEndInInterval - payoutStartInInterval);

      if (payoutFraction > 0 && nextBalance > 0) {
        nextBalance = nextBalance * Math.pow(1 + cfkGrowthRate, payoutFraction);
        const plannedPayout = cfkAnnualPayout * payoutFraction;
        yearIncome = Math.min(plannedPayout, nextBalance);
        nextBalance = Math.max(0, nextBalance - yearIncome);
      }

      cfkSimBalance = nextBalance;
      cfkYearIncomeByAge.set(age, yearIncome);
    }

    for (let age = timelineStartAge; age <= maxAge; age++) {
      let cfkIncome = 0;
      let freeIncome = 0;
      let pensionIncome = 0;
      let aowIncome = 0;
      const cfkBalance = cfkYearStartBalanceByAge.get(age) ?? 0;
      cfkIncome = cfkYearIncomeByAge.get(age) ?? 0;

      const accountPoints = freeAccountTimelines.map((rows) => rows.get(age));
      freeIncome = accountPoints.reduce((sum, point) => sum + (point?.income ?? 0), 0);
      const freeWealthBalanceForAge = accountPoints.some(Boolean)
        ? accountPoints.reduce((sum, point) => sum + (point?.balance ?? 0), 0) : null;

      if (age < aowAge) {
        pensionBalance = getPensionBalanceAtAge(age);
      } else if (age < aowAge + pensionPayoutYears && pensionPayoutYears > 0) {
        pensionBalance = pensionBalanceDuringPayout;
        const grownPensionBalance = pensionBalanceDuringPayout * (1 + pensionPayoutGrowthRate);
        const annuityPayout = Math.min(pensionAnnualPayout, grownPensionBalance);
        pensionIncome = annuityPayout;
        pensionBalanceDuringPayout = Math.max(0, grownPensionBalance - annuityPayout);
      } else if (age >= aowAge + pensionPayoutYears) {
        pensionBalance = 0;
      }

      if (age >= aowAge && aowAnnualIncome > 0) {
        aowIncome = aowAnnualIncome;
      }

      const nextGenerationPoint = nextGenerationByAge.get(age);

      incomeData.push({
        age,
        aow: aowIncome,
        cfk: cfkIncome,
        vrij: freeIncome,
        freeIncomeEntries: freeWealthAccounts.map((account, index) => ({
          id: account.id, name: freeWealthAccounts.length === 1 ? "Vrij Vermogen Animo" : account.name,
          color: ACCOUNT_COLORS[index], taxSystem: account.taxSystem ?? "box3", annualAmount: accountPoints[index]?.income ?? 0
        })),
        pensioen: pensionIncome
      });

      potData.push({
        age,
        cfk: cfkBalance,
        vrij: freeWealthBalanceForAge,
        vva1: accountPoints[0]?.balance ?? null,
        vva2: accountPoints[1]?.balance ?? null,
        pensioen: pensionBalance,
        nextgen: nextGenerationPoint?.nextgen ?? null,
        ng1: nextGenerationPoint?.ng1 ?? null,
        ng2: nextGenerationPoint?.ng2 ?? null
      });
    }

    return {
      incomeData,
      potData,
      careerEndValue,
      freeWealthStartValue:
        potData.find((row) => row.age === maxPayoutToAge)?.vrij ??
        potData[0]?.vrij ??
        startAmount,
      cfkAnnualPayout,
      cfkBalanceAtCareerEnd,
      cfkBalanceAtPayoutStart,
      cfkPayoutEndAge,
      pensionCapitalAtAow,
      pensionAnnualPayout,
      pensionPayoutYears,
      aowAnnualIncome,
      freeWealthEndAge,
      nextGenerationHorizonAge,
      maxAge
    };
  }, [
    freeWealthAccounts,
    nextGenerationAccounts,
    nextGenerationAthleteStartAge,
    aowAge,
    annualReturn,
    annualReturn2,
    annualReturn3,
    calculationData,
    careerStartAge,
    careerEndAge,
    cfkDurationMonths,
    cfkPot,
    cfkReturnRate,
    cfkStartAge,
    freeWealthPayouts,
    getMonthlyDepositForMonth,
    getOneTimeExtraForMonth,
    investmentHorizon,
    investmentHorizon2,
    investmentHorizon3,
    freeWealthSwitchToConservative,
    freeWealthConservativeFromYear,
    getMonthlyDepositForMonth2,
    getMonthlyDepositForMonth3,
    getOneTimeExtraForMonth2,
    getOneTimeExtraForMonth3,
    pensionAowEnabled,
    pensionReturnRate,
    pensionYearsAbroad,
    annualReturnBehouden,
    startAge,
    startAge2,
    startAge3,
    startAmount,
    startAmount2,
    startAmount3,
    timelineStartAge
  ]);

  const lifelineTicks = useMemo(() => {
    const span = Math.max(1, lifeline.maxAge - timelineStartAge);
    let step = 1;
    if (span > 40) {
      step = 5;
    } else if (span > 25) {
      step = 4;
    } else if (span > 15) {
      step = 2;
    }
    const ticks = [];
    for (let age = timelineStartAge; age <= lifeline.maxAge; age += step) {
      ticks.push(age);
    }
    if (ticks[ticks.length - 1] !== lifeline.maxAge) {
      ticks.push(lifeline.maxAge);
    }
    return ticks;
  }, [lifeline.maxAge, timelineStartAge]);
  const lifelineFullMaxAge = Math.max(88, lifeline.maxAge);
  const lifelineFullTicks = useMemo(() => {
    const span = Math.max(1, lifelineFullMaxAge - timelineStartAge);
    let step = 1;
    if (span > 40) {
      step = 5;
    } else if (span > 25) {
      step = 4;
    } else if (span > 15) {
      step = 2;
    }
    const ticks = [];
    for (let age = timelineStartAge; age <= lifelineFullMaxAge; age += step) {
      ticks.push(age);
    }
    if (ticks[ticks.length - 1] !== lifelineFullMaxAge) {
      ticks.push(lifelineFullMaxAge);
    }
    return ticks;
  }, [lifelineFullMaxAge, timelineStartAge]);

  const lifelinePhases = useMemo(() => {
    const maxPayoutToAge = freeWealthPayouts.reduce(
      (max, row) => (row.amount > 0 ? Math.max(max, row.toAge) : max),
      startAge
    );
    const freeEnd = Math.max(maxPayoutToAge + 1, lifeline.freeWealthEndAge);
    const pensionEnd = aowAge + lifeline.pensionPayoutYears;
    return [
      { key: "career", label: "Carrière", start: careerStartAge, end: careerEndAge, color: "rgba(101,195,104,0.18)" },
      { key: "bridge", label: "Vrij Vermogen Animo", start: careerEndAge, end: cfkStartAge, color: "transparent" },
      { key: "cfk", label: "CFK", start: cfkStartAge, end: lifeline.cfkPayoutEndAge, color: "rgba(13,42,40,0.14)" },
      { key: "free", label: "Vrije periode", start: lifeline.cfkPayoutEndAge, end: freeEnd, color: "transparent" },
      { key: "pension", label: "Pensioen Animo", start: aowAge, end: pensionEnd, color: "rgba(102,114,168,0.14)" },
      { key: "aow", label: "AOW-uitkering", start: aowAge, end: lifeline.maxAge, color: "transparent" }
    ];
  }, [
    aowAge,
    careerStartAge,
    careerEndAge,
    cfkStartAge,
    freeWealthPayouts,
    startAge,
    lifeline.cfkPayoutEndAge,
    lifeline.freeWealthEndAge,
    lifeline.pensionPayoutYears,
    lifeline.maxAge
  ]);
  const lifelineFreeWealthPayoutAreas = useMemo(() => {
    const payoutAges = lifeline.incomeData
      .filter((row) => (row.vrij || 0) > 0)
      .map((row) => row.age)
      .sort((a, b) => a - b);

    if (payoutAges.length === 0) {
      return [];
    }

    const mergedRanges = [];
    let currentStart = payoutAges[0];
    let currentEnd = payoutAges[0];

    for (let i = 1; i < payoutAges.length; i++) {
      const age = payoutAges[i];
      if (age <= currentEnd + 1) {
        currentEnd = age;
        continue;
      }
      mergedRanges.push({ start: currentStart - 0.5, end: currentEnd + 0.5 });
      currentStart = age;
      currentEnd = age;
    }
    mergedRanges.push({ start: currentStart - 0.5, end: currentEnd + 0.5 });

    return mergedRanges;
  }, [lifeline.incomeData]);

  const freeWealthScenarioLowFactor = accountProjections[0].expected > 0 ? accountProjections[0].low / accountProjections[0].expected : 1;
  const freeWealthScenarioHighFactor = accountProjections[0].expected > 0 ? accountProjections[0].high / accountProjections[0].expected : 1;
  const pensionScenarioLowFactor = finalBalance2 > 0 ? worstCaseBalance2 / finalBalance2 : 1;
  const pensionScenarioHighFactor = finalBalance2 > 0 ? bestCaseBalance2 / finalBalance2 : 1;

  const lifelineCfkGraphData = useMemo(() => {
    const ZERO_EPSILON = 1; // euro
    const cfkState = { seenPositive: false, hitZero: false };
    const pensioenState = { seenPositive: false, hitZero: false };

    const normalizeSeriesValue = (rawValue, state) => {
      if (rawValue == null) {
        return null;
      }
      if (state.hitZero) {
        return null;
      }
      const numericValue = Number(rawValue) || 0;
      if (Math.abs(numericValue) <= ZERO_EPSILON) {
        if (state.seenPositive) {
          state.hitZero = true;
          return 0;
        }
        return 0;
      }
      if (numericValue > 0) {
        state.seenPositive = true;
        return numericValue;
      }
      if (state.seenPositive && numericValue <= 0) {
        state.hitZero = true;
        return 0;
      }
      return numericValue;
    };
    const getIllustrativeVolatilityFactor = (selectedProfile) => {
      if (selectedProfile === "Ambitieus") {
        return 1.0;
      }
      if (selectedProfile === "Gedreven") {
        return 0.88;
      }
      return 0.78;
    };

    const addIllustrativePath = (rows, valueKey, lowKey, highKey, outputKey, volatilityFactor) => {
      const visibleIndexes = rows
        .map((row, index) => ({ index, value: row[valueKey] }))
        .filter((item) => item.value != null && item.value > 0)
        .map((item) => item.index);

      if (visibleIndexes.length === 0) {
        return rows;
      }

      const firstIndex = visibleIndexes[0];
      const lastIndex = visibleIndexes[visibleIndexes.length - 1];
      const span = Math.max(1, lastIndex - firstIndex);

      return rows.map((row, index) => {
        const expectedValue = row[valueKey];
        const lowValue = row[lowKey];
        const highValue = row[highKey];

        if (expectedValue == null || lowValue == null || highValue == null) {
          return { ...row, [outputKey]: null };
        }

        const progress = Math.max(0, Math.min(1, (index - firstIndex) / span));
        const taper = Math.sin(progress * Math.PI);
        const wave =
          Math.sin((index - firstIndex) * 1.7) * 0.72 +
          Math.sin((index - firstIndex) * 0.83 + 1.1) * 0.28;
        const availableRange = Math.min(
          Math.max(0, highValue - expectedValue),
          Math.max(0, expectedValue - lowValue)
        );
        const deviation = availableRange * volatilityFactor * taper * wave;
        const exampleValue = Math.min(highValue, Math.max(lowValue, expectedValue + deviation));

        return {
          ...row,
          [outputKey]: index === firstIndex || index === lastIndex ? expectedValue : exampleValue
        };
      });
    };

    const baseData = lifeline.potData.map((row) => {
      const rawCfk =
        hasCfk && row.age >= careerStartAge && row.age <= lifeline.cfkPayoutEndAge ? row.cfk : null;
      const rawVva = accountGraphValue(freeWealthAccounts[0], row.age, row.vva1, accountProjections[0].expected > 0);
      const secondAccount = freeWealthAccounts[1];
      const rawVva2 = secondAccount ? accountGraphValue(secondAccount, row.age, row.vva2, accountProjections[1].expected > 0) : null;
      const rawPensioen = row.age >= startAge2 ? row.pensioen : null;


      const cfkValue = normalizeSeriesValue(rawCfk, cfkState);
      const vvaValue = rawVva;
      const vva2Value = rawVva2;
      const pensioenValue = normalizeSeriesValue(rawPensioen, pensioenState);

      return {
        age: row.age,
        cfk: cfkValue,
        vva: vvaValue,
        vva2: vva2Value,
        vva2Low: vva2Value == null ? null : vva2Value * (accountProjections[1]?.expected > 0 ? accountProjections[1].low / accountProjections[1].expected : 1),
        vva2High: vva2Value == null ? null : vva2Value * (accountProjections[1]?.expected > 0 ? accountProjections[1].high / accountProjections[1].expected : 1),
        vva2Band: vva2Value == null ? null : vva2Value * (accountProjections[1]?.expected > 0 ? (accountProjections[1].high - accountProjections[1].low) / accountProjections[1].expected : 0),
        vvaLow: vvaValue != null ? vvaValue * freeWealthScenarioLowFactor : null,
        vvaHigh: vvaValue != null ? vvaValue * freeWealthScenarioHighFactor : null,
        vvaBand:
          vvaValue != null
            ? Math.max(0, vvaValue * (freeWealthScenarioHighFactor - freeWealthScenarioLowFactor))
            : null,
        pensioenLow: pensioenValue != null ? pensioenValue * pensionScenarioLowFactor : null,
        pensioenHigh: pensioenValue != null ? pensioenValue * pensionScenarioHighFactor : null,
        pensioenBand:
          pensioenValue != null
            ? Math.max(0, pensioenValue * (pensionScenarioHighFactor - pensionScenarioLowFactor))
            : null,
        pensioen: pensioenValue,
        nextgen: row.ng1,
        nextgen2: row.ng2
      };
    });

    return addIllustrativePath(
      addIllustrativePath(
        addIllustrativePath(baseData, "vva2", "vva2Low", "vva2High", "vva2Example",
          getIllustrativeVolatilityFactor(freeWealthAccounts[1]?.profile)),
        "vva",
        "vvaLow",
        "vvaHigh",
        "vvaExample",
        getIllustrativeVolatilityFactor(freeWealthAccounts[0].profile)
      ),
      "pensioen",
      "pensioenLow",
      "pensioenHigh",
      "pensioenExample",
      getIllustrativeVolatilityFactor(profile2)
    );
  }, [
    freeWealthAccounts,
    accountProjections,
    hasCfk,
    lifeline.potData,
    freeWealthVisibleEndAge,
    freeWealthScenarioLowFactor,
    freeWealthScenarioHighFactor,
    pensionScenarioLowFactor,
    pensionScenarioHighFactor,
    startAge,
    startAge2,
    startAge3,
    careerStartAge,
    profile,
    profile2
  ]);
  const hasPension = (lifeline.pensionCapitalAtAow ?? 0) > 0;
  const hasAowIncome = pensionAowEnabled && (lifeline.aowAnnualIncome || 0) > 0;
  const hasNextGeneration = lifeline.potData.some((row) => (row.nextgen || 0) > 0);
  const lifelineWeekGraphData = useMemo(() => {
    const firstRow = lifelineCfkGraphData[0] ?? { cfk: null, vva: 0, pensioen: 0, nextgen: 0 };
    const cfkStartRow = lifelineCfkGraphData.find((row) => row.age >= careerStartAge && row.cfk != null) ?? firstRow;
    const nextGenStartRow = lifelineCfkGraphData.find((row) => row.nextgen != null) ?? firstRow;
    const weekStartCfk = hasCfk ? cfkStartRow.cfk ?? 0 : null;
    const weekStartVva = lifelineCfkGraphData.find((row) => row.vva != null)?.vva ?? null;
    const weekStartVva2 = lifelineCfkGraphData.find((row) => row.vva2 != null)?.vva2 ?? null;
    const weekStartPensioen = hasPension ? firstRow.pensioen ?? 0 : null;
    const weekStartNextGen = nextGenStartRow.nextgen ?? null;
    const weekStartNextGen2 = lifelineCfkGraphData.find(row => row.nextgen2 != null)?.nextgen2 ?? null;
    return Array.from({ length: 7 }, (_, index) => ({
      day: index + 1,
      cfk: weekStartCfk,
      vva: weekStartVva,
      vva2: weekStartVva2,
      pensioen: weekStartPensioen,
      nextgen: weekStartNextGen,
      nextgen2: weekStartNextGen2
    }));
  }, [careerStartAge, lifelineCfkGraphData, hasCfk, hasPension, hasNextGeneration, startAge, startAge3]);
  const lifelineVisiblePhases = useMemo(() => {
    if (lifelineZoomMode === "week") {
      return [];
    }
    if (lifelineZoomMode === "career") {
      return lifelinePhases.filter((phase) => phase.key === "career" && phase.end > phase.start);
    }
    return lifelinePhases.filter(
      (phase) =>
        phase.end > phase.start &&
        (
          phase.key === "career" ||
          (phase.key === "cfk" && hasCfk) ||
          (phase.key === "pension" && hasPension) ||
          (phase.key === "aow" && hasAowIncome)
        )
    );
  }, [hasAowIncome, hasCfk, hasPension, lifelinePhases, lifelineZoomMode]);
  const lifelinePhaseBoundaries = useMemo(() => {
    if (lifelineZoomMode === "week") {
      return [];
    }
    if (lifelineZoomMode === "career") {
      return [careerStartAge, careerEndAge];
    }
    const markers = [careerStartAge, careerEndAge];
    if (hasCfk) {
      markers.push(cfkStartAge, lifeline.cfkPayoutEndAge);
    }
    if (hasPension) {
      markers.push(aowAge, aowAge + lifeline.pensionPayoutYears);
    }
    if (hasAowIncome) {
      markers.push(aowAge, lifeline.maxAge);
    }
    return Array.from(new Set(markers)).sort((a, b) => a - b);
  }, [
    aowAge,
    careerEndAge,
    careerStartAge,
    cfkStartAge,
    hasAowIncome,
    hasCfk,
    hasPension,
    lifeline.cfkPayoutEndAge,
    lifeline.maxAge,
    lifeline.pensionPayoutYears,
    lifelineZoomMode
  ]);
  const lifelineChartView = useMemo(() => {
    if (lifelineZoomMode === "week") {
      const dayLabels = {
        1: "maandag",
        2: "dinsdag",
        3: "woensdag",
        4: "donderdag",
        5: "vrijdag",
        6: "zaterdag",
        7: "zondag"
      };
      const maxWeekValue = Math.max(
        ...lifelineWeekGraphData.map((row) => Math.max(row.cfk || 0, row.vva || 0, row.vva2 || 0, row.pensioen || 0, row.nextgen || 0, row.nextgen2 || 0)),
        0
      );
      const weekMarkerTopValue = maxWeekValue > 0 ? maxWeekValue * 0.72 : 2.3;
      return {
        data: lifelineWeekGraphData,
        xDataKey: "day",
        xDomain: [1, 7],
        xTicks: [1, 2, 3, 4, 5, 6, 7],
        xTickFormatter: (value) => dayLabels[value] ?? `${value}`,
        showWeekNote: true,
        weekMarkerTopValue
      };
    }
    if (lifelineZoomMode === "career") {
      const data = lifelineCfkGraphData.filter((row) => row.age >= careerStartAge && row.age <= careerEndAge);
      const xTicks = [];
      for (let age = careerStartAge; age <= careerEndAge; age += 1) {
        xTicks.push(age);
      }
      if (xTicks[xTicks.length - 1] !== careerEndAge) {
        xTicks.push(careerEndAge);
      }
      return {
        data,
        xDataKey: "age",
        xDomain: [careerStartAge, careerEndAge],
        xTicks,
        xTickFormatter: undefined,
        showWeekNote: false,
        weekMarkerTopValue: 0
      };
    }
    return {
      data: lifelineCfkGraphData,
      xDataKey: "age",
      xDomain: [timelineStartAge, lifelineFullMaxAge],
      xTicks: lifelineFullTicks,
      xTickFormatter: undefined,
      showWeekNote: false,
      weekMarkerTopValue: 0
    };
  }, [
    careerEndAge,
    careerStartAge,
    lifeline.maxAge,
    lifelineCfkGraphData,
    lifelineFullMaxAge,
    lifelineFullTicks,
    lifelineTicks,
    lifelineWeekGraphData,
    lifelineZoomMode,
    timelineStartAge
  ]);

  const lifelineYAxisMax = useMemo(() => {
    if (lifelineZoomMode === "week") {
      const weekMax = Math.max(
        ...lifelineChartView.data.map((row) => Math.max(row.cfk || 0, row.vva || 0, row.vva2 || 0, row.pensioen || 0, row.nextgen || 0, row.nextgen2 || 0)),
        4
      );
      return Math.max(4, weekMax * 1.05);
    }

    const lineMax = Math.max(
      ...lifelineChartView.data.map((row) => Math.max(row.cfk || 0, row.vva || 0, row.vva2 || 0, row.pensioen || 0, row.nextgen || 0, row.nextgen2 || 0)),
      0
    );
    const aowOverlayMax = hasAowIncome
      ? hasPension
        ? (lifeline.aowAnnualIncome || 0) + (lifeline.pensionAnnualPayout || 0)
        : (lifeline.aowAnnualIncome || 0)
      : 0;
    const baseline = Math.max(1, lineMax, aowOverlayMax);
    return baseline * 1.05;
  }, [
    hasAowIncome,
    hasPension,
    lifeline.aowAnnualIncome,
    lifeline.pensionAnnualPayout,
    lifelineChartView.data,
    lifelineZoomMode
  ]);
  const lifelineCareerStartMarkerLeft = useMemo(() => {
    if (lifelineZoomMode !== "full" || !lifelineChartSize.width) {
      return null;
    }
    const marginLeft = 0;
    const marginRight = 16;
    const yAxisWidth = 60;
    const [domainStart, domainEnd] = lifelineChartView.xDomain;
    const span = Math.max(1, domainEnd - domainStart);
    const plotWidth = lifelineChartSize.width - marginLeft - marginRight - yAxisWidth;
    if (plotWidth <= 0) {
      return null;
    }
    const ratio = (careerStartAge - domainStart) / span;
    return marginLeft + yAxisWidth + Math.max(0, Math.min(1, ratio)) * plotWidth;
  }, [careerStartAge, lifelineChartSize.width, lifelineChartView.xDomain, lifelineZoomMode]);

  const lifelineCareerEndMarkerLeft = useMemo(() => {
    if (lifelineZoomMode !== "full" || !lifelineChartSize.width) {
      return null;
    }
    const marginLeft = 0;
    const marginRight = 16;
    const yAxisWidth = 60;
    const [domainStart, domainEnd] = lifelineChartView.xDomain;
    const span = Math.max(1, domainEnd - domainStart);
    const plotWidth = lifelineChartSize.width - marginLeft - marginRight - yAxisWidth;
    if (plotWidth <= 0) {
      return null;
    }
    const ratio = (careerEndAge - domainStart) / span;
    return marginLeft + yAxisWidth + Math.max(0, Math.min(1, ratio)) * plotWidth;
  }, [careerEndAge, lifelineChartSize.width, lifelineChartView.xDomain, lifelineZoomMode]);

  useEffect(() => {
    if (!isDraggingCareerEndAge && !isDraggingCareerStartAge) {
      return undefined;
    }

    const handleMouseMove = (event) => {
      if (!lifelineChartContainerRef.current || lifelineZoomMode !== "full") {
        return;
      }
      const rect = lifelineChartContainerRef.current.getBoundingClientRect();
      const marginLeft = 0;
      const marginRight = 16;
      const yAxisWidth = 60;
      const plotLeft = rect.left + marginLeft + yAxisWidth;
      const plotWidth = rect.width - marginLeft - marginRight - yAxisWidth;
      if (plotWidth <= 0) {
        return;
      }

      const rawX = Math.min(plotLeft + plotWidth, Math.max(plotLeft, event.clientX));
      const ratio = (rawX - plotLeft) / plotWidth;
      const [domainStart, domainEnd] = lifelineChartView.xDomain;
      const rawAge = Math.round(domainStart + ratio * (domainEnd - domainStart));
      if (isDraggingCareerStartAge) {
        const minCareerStart = 18;
        const maxCareerStart = Math.max(minCareerStart, careerEndAge - 1);
        const nextCareerStart = Math.min(maxCareerStart, Math.max(minCareerStart, rawAge));
        setCareerPhaseStartAge(nextCareerStart);
      } else {
        const minCareerEnd = careerStartAge + 1;
        const maxCareerEnd = 50;
        const nextCareerEnd = Math.min(maxCareerEnd, Math.max(minCareerEnd, rawAge));
        setCareerEndAge(nextCareerEnd);
      }
    };

    const handleMouseUp = () => {
      setIsDraggingCareerStartAge(false);
      setIsDraggingCareerEndAge(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [
    careerEndAge,
    careerStartAge,
    isDraggingCareerEndAge,
    isDraggingCareerStartAge,
    lifelineChartView.xDomain,
    lifelineZoomMode
  ]);
  const incomeChartData = useMemo(() => mergeAdditionalIncome(lifeline.incomeData, additionalIncomes), [lifeline.incomeData, additionalIncomes]);
  const incomeChartTicks = useMemo(() => incomeAgeTicks(incomeChartData), [incomeChartData]);
  const hasAdditionalIncome = additionalIncomes.some(isConfiguredIncome);
  const incomeChartEndAge = incomeChartData.at(-1)?.age ?? lifeline.maxAge;
  const hoveredIncomePoint = hoveredIncomeIndex != null ? incomeChartData[hoveredIncomeIndex] : null;
  const pinnedIncomePoint = pinnedIncomeIndex != null ? incomeChartData[pinnedIncomeIndex] : null;
  const incomeTooltipAnchor = useMemo(() => {
    if (!hoveredIncomePoint || !incomeChartSize.width || !incomeChartSize.height || incomeChartData.length === 0) {
      return null;
    }

    const margin = { top: 10, right: 16, left: 0, bottom: 4 };
    const yAxisWidth = 60;
    const plotWidth = incomeChartSize.width - margin.left - margin.right - yAxisWidth;
    const plotHeight = incomeChartSize.height - margin.top - margin.bottom;
    if (plotWidth <= 0 || plotHeight <= 0) {
      return null;
    }

    const step = plotWidth / incomeChartData.length;
    const rawLeft = margin.left + yAxisWidth + step * hoveredIncomeIndex + step / 2;
    const halfTooltipWidth = Math.min(180, incomeChartSize.width / 2);
    const left = Math.max(halfTooltipWidth, Math.min(incomeChartSize.width - halfTooltipWidth, rawLeft));
    const maxTotal = Math.max(
      ...incomeChartData.map(incomeChartTotal),
      1
    );
    const total = incomeChartTotal(hoveredIncomePoint);
    const top = margin.top + (1 - total / maxTotal) * plotHeight;

    return { left, top };
  }, [hoveredIncomePoint, incomeChartSize.width, incomeChartSize.height, incomeChartData, hoveredIncomeIndex]);
  const hoveredPotPoint = hoveredPotIndex != null ? lifeline.potData[hoveredPotIndex] : null;
  const potTooltipAnchor = useMemo(() => {
    if (!hoveredPotPoint || !potChartSize.width || !potChartSize.height || lifeline.potData.length === 0) {
      return null;
    }

    const margin = { top: 10, right: 16, left: 0, bottom: 4 };
    const yAxisWidth = 60;
    const plotWidth = potChartSize.width - margin.left - margin.right - yAxisWidth;
    const plotHeight = potChartSize.height - margin.top - margin.bottom;
    if (plotWidth <= 0 || plotHeight <= 0) {
      return null;
    }

    const step = plotWidth / lifeline.potData.length;
    const left = margin.left + yAxisWidth + step * hoveredPotIndex + step / 2;
    const maxTotal = Math.max(
      ...lifeline.potData.map((row) => (row.cfk || 0) + (row.vrij || 0) + (row.pensioen || 0) + (row.nextgen || 0)),
      1
    );
    const total =
      (hoveredPotPoint.cfk || 0) +
      (hoveredPotPoint.vrij || 0) +
      (hoveredPotPoint.pensioen || 0) +
      (hoveredPotPoint.nextgen || 0);
    const top = margin.top + (1 - total / maxTotal) * plotHeight;

    return { left, top };
  }, [hoveredPotPoint, potChartSize.width, potChartSize.height, lifeline.potData, hoveredPotIndex]);

  // Preserve the life card's existing peak-value meaning, now summed at the same age.
  const freeWealthPeakPoint = lifelineCfkGraphData.reduce((peak, row) =>
    (row.vva || 0) + (row.vva2 || 0) > (peak.vva || 0) + (peak.vva2 || 0) ? row : peak,
    lifelineCfkGraphData[0] || {});
  const freeWealthExpectedEndResult = (freeWealthPeakPoint.vva || 0) + (freeWealthPeakPoint.vva2 || 0);
  const cfkExpectedEndResult = lifelineCfkGraphData.reduce((maxValue, row) => {
    if (row.cfk == null) {
      return maxValue;
    }
    return Math.max(maxValue, row.cfk);
  }, 0);
  const pensionExpectedEndResult = lifeline.pensionCapitalAtAow ?? 0;
  const pensionReturnOnNetContribution = pensionExpectedEndResult - pensionNetOwnContributionTotal;
  const pensionTaxBenefitPct =
    pensionGrossContributionTotal > 0
      ? (pensionTaxRefundOnOneTimeContributions / pensionGrossContributionTotal) * 100
      : 0;
  const pensionReturnOnNetContributionPct =
    pensionNetOwnContributionTotal > 0
      ? (pensionReturnOnNetContribution / pensionNetOwnContributionTotal) * 100
      : 0;
  const isLifelineFocusMode = Boolean(activeScenarioBandKey);
  const showLifelineCfkLine = hasCfk && (!isLifelineFocusMode || activeScenarioBandKey === "cfk");
  const showLifelinePensioenLine = hasPension && (!isLifelineFocusMode || activeScenarioBandKey === "pensioen");
  const cycleScenarioFocus = (key) => {
    setActiveScenarioBandKey((prevKey) => {
      if (prevKey !== key) {
        setActiveScenarioFocusMode("band");
        return key;
      }
      if (activeScenarioFocusMode === "band") {
        setActiveScenarioFocusMode("motion");
        return key;
      }
      setActiveScenarioFocusMode("band");
      return null;
    });
  };
  const incomeCareerPhaseStart = Math.max(careerStartAge, timelineStartAge);
  const incomeCareerPhaseEnd = Math.min(careerEndAge, lifeline.maxAge);
  const hasIncomeCareerPhase = incomeCareerPhaseEnd > incomeCareerPhaseStart;
  const getLifelinePhaseLabelLeft = (phase, domainStart, domainEnd) => {
    if (!lifelineChartSize.width) {
      return "50%";
    }
    const marginLeft = 0;
    const marginRight = 16;
    const yAxisWidth = 60;
    const span = Math.max(1, domainEnd - domainStart);
    const plotWidth = lifelineChartSize.width - marginLeft - marginRight - yAxisWidth;
    const centerAge = (phase.start + phase.end) / 2;
    const ratio = (centerAge - domainStart) / span;
    const x = marginLeft + yAxisWidth + Math.max(0, Math.min(1, ratio)) * Math.max(0, plotWidth);
    return `${x}px`;
  };
  const getIncomeCareerLabelLeft = () => {
    if (!incomeChartSize.width) {
      return "50%";
    }
    const marginLeft = 0;
    const marginRight = 16;
    const yAxisWidth = 60;
    const span = Math.max(1, incomeChartEndAge - timelineStartAge);
    const plotWidth = incomeChartSize.width - marginLeft - marginRight - yAxisWidth;
    const centerAge = (incomeCareerPhaseStart + incomeCareerPhaseEnd) / 2;
    const ratio = (centerAge - timelineStartAge) / span;
    const x = marginLeft + yAxisWidth + Math.max(0, Math.min(1, ratio)) * Math.max(0, plotWidth);
    return `${x}px`;
  };

  const getCalculatorModel = (calculatorIndex) => {
    if (calculatorIndex === 0) {
      return {
        startAmount,
        setStartAmount,
        startAge,
        setStartAge,
        childAge: 1,
        setChildAge: () => {},
        phase1MonthlyDeposit,
        setPhase1MonthlyDeposit,
        phase1Years,
        setPhase1Years,
        isCalculatorExpanded,
        setIsCalculatorExpanded,
        investmentHorizon,
        setInvestmentHorizon,
        phase2MonthlyDeposit,
        setPhase2MonthlyDeposit,
        phase2EndYear,
        setPhase2EndYear,
        phase3MonthlyDeposit,
        setPhase3MonthlyDeposit,
        phase3EndYear,
        setPhase3EndYear,
        phase4MonthlyDeposit,
        setPhase4MonthlyDeposit,
        phase4EndYear,
        setPhase4EndYear,
        phase5MonthlyDeposit,
        setPhase5MonthlyDeposit,
        phase5EndYear,
        setPhase5EndYear,
        phase6MonthlyDeposit,
        setPhase6MonthlyDeposit,
        phase6EndYear,
        setPhase6EndYear,
        startDepositsInYear2,
        setStartDepositsInYear2,
        isOneTimeExtrasExpanded,
        setIsOneTimeExtrasExpanded,
        oneTimeExtras,
        updateOneTimeExtra,
        profile,
        setProfile,
        finalBalanceCurrent: finalBalance,
        calculationDataCurrent: calculationData,
        chartContainerRefCurrent: chartContainerRef,
        hoveredPointCurrent: hoveredPoint,
        tooltipAnchorCurrent: tooltipAnchor,
        setHoveredIndexCurrent: setHoveredIndex,
        barYearTicksCurrent: barYearTicks,
        worstCaseBalanceCurrent: worstCaseBalance,
        bestCaseBalanceCurrent: bestCaseBalance
      };
    }

    if (calculatorIndex === 1) {
      return {
        startAmount: startAmount2,
        setStartAmount: setStartAmount2,
        startAge: startAge2,
        setStartAge: setStartAge2,
        childAge: 1,
        setChildAge: () => {},
        phase1MonthlyDeposit: phase1MonthlyDeposit2,
        setPhase1MonthlyDeposit: setPhase1MonthlyDeposit2,
        phase1Years: phase1Years2,
        setPhase1Years: setPhase1Years2,
        isCalculatorExpanded: isCalculatorExpanded2,
        setIsCalculatorExpanded: setIsCalculatorExpanded2,
        investmentHorizon: investmentHorizon2,
        setInvestmentHorizon: setInvestmentHorizon2,
        phase2MonthlyDeposit: phase2MonthlyDeposit2,
        setPhase2MonthlyDeposit: setPhase2MonthlyDeposit2,
        phase2EndYear: phase2EndYear2,
        setPhase2EndYear: setPhase2EndYear2,
        phase3MonthlyDeposit: phase3MonthlyDeposit2,
        setPhase3MonthlyDeposit: setPhase3MonthlyDeposit2,
        phase3EndYear: phase3EndYear2,
        setPhase3EndYear: setPhase3EndYear2,
        phase4MonthlyDeposit: phase4MonthlyDeposit2,
        setPhase4MonthlyDeposit: setPhase4MonthlyDeposit2,
        phase4EndYear: phase4EndYear2,
        setPhase4EndYear: setPhase4EndYear2,
        phase5MonthlyDeposit: phase5MonthlyDeposit2,
        setPhase5MonthlyDeposit: setPhase5MonthlyDeposit2,
        phase5EndYear: phase5EndYear2,
        setPhase5EndYear: setPhase5EndYear2,
        phase6MonthlyDeposit: phase6MonthlyDeposit2,
        setPhase6MonthlyDeposit: setPhase6MonthlyDeposit2,
        phase6EndYear: phase6EndYear2,
        setPhase6EndYear: setPhase6EndYear2,
        startDepositsInYear2: startDepositsInYear22,
        setStartDepositsInYear2: setStartDepositsInYear22,
        isOneTimeExtrasExpanded: isOneTimeExtrasExpanded2,
        setIsOneTimeExtrasExpanded: setIsOneTimeExtrasExpanded2,
        oneTimeExtras: oneTimeExtras2,
        updateOneTimeExtra: updateOneTimeExtra2,
        profile: profile2,
        setProfile: setProfile2,
        finalBalanceCurrent: finalBalance2,
        calculationDataCurrent: calculationData2,
        chartContainerRefCurrent: chartContainerRef2,
        hoveredPointCurrent: hoveredPoint2,
        tooltipAnchorCurrent: tooltipAnchor2,
        setHoveredIndexCurrent: setHoveredIndex2,
        barYearTicksCurrent: barYearTicks2,
        worstCaseBalanceCurrent: worstCaseBalance2,
        bestCaseBalanceCurrent: bestCaseBalance2
      };
    }

    return {
      startAmount: startAmount3,
      setStartAmount: setStartAmount3,
      startAge: startAge3,
      setStartAge: setStartAge3,
      phase1MonthlyDeposit: phase1MonthlyDeposit3,
      setPhase1MonthlyDeposit: setPhase1MonthlyDeposit3,
      phase1Years: phase1Years3,
      setPhase1Years: setPhase1Years3,
      isCalculatorExpanded: isCalculatorExpanded3,
      setIsCalculatorExpanded: setIsCalculatorExpanded3,
      investmentHorizon: investmentHorizon3,
      setInvestmentHorizon: setInvestmentHorizon3,
      phase2MonthlyDeposit: phase2MonthlyDeposit3,
      setPhase2MonthlyDeposit: setPhase2MonthlyDeposit3,
      phase2EndYear: phase2EndYear3,
      setPhase2EndYear: setPhase2EndYear3,
      phase3MonthlyDeposit: phase3MonthlyDeposit3,
      setPhase3MonthlyDeposit: setPhase3MonthlyDeposit3,
      phase3EndYear: phase3EndYear3,
      setPhase3EndYear: setPhase3EndYear3,
      phase4MonthlyDeposit: phase4MonthlyDeposit3,
      setPhase4MonthlyDeposit: setPhase4MonthlyDeposit3,
      phase4EndYear: phase4EndYear3,
      setPhase4EndYear: setPhase4EndYear3,
      phase5MonthlyDeposit: phase5MonthlyDeposit3,
      setPhase5MonthlyDeposit: setPhase5MonthlyDeposit3,
      phase5EndYear: phase5EndYear3,
      setPhase5EndYear: setPhase5EndYear3,
      phase6MonthlyDeposit: phase6MonthlyDeposit3,
      setPhase6MonthlyDeposit: setPhase6MonthlyDeposit3,
      phase6EndYear: phase6EndYear3,
      setPhase6EndYear: setPhase6EndYear3,
      startDepositsInYear2: startDepositsInYear23,
      setStartDepositsInYear2: setStartDepositsInYear23,
      isOneTimeExtrasExpanded: false,
      setIsOneTimeExtrasExpanded: () => {},
      oneTimeExtras: oneTimeExtras3,
      updateOneTimeExtra: updateOneTimeExtra3,
      profile: profile3,
      setProfile: setProfile3,
      finalBalanceCurrent: finalBalance3,
      calculationDataCurrent: calculationData3,
      chartContainerRefCurrent: chartContainerRef3,
      hoveredPointCurrent: hoveredPoint3,
      tooltipAnchorCurrent: tooltipAnchor3,
      setHoveredIndexCurrent: setHoveredIndex3,
      barYearTicksCurrent: barYearTicks3,
      worstCaseBalanceCurrent: worstCaseBalance3,
      bestCaseBalanceCurrent: bestCaseBalance3
    };
  };

  return (
    <div
      style={{
        width: "100%",
        minHeight: "100vh",
        backgroundColor: "#0d2a28",
        padding: "24px 0",
        fontFamily:
          'Satoshi, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      }}
    >
      <div
        style={{
          maxWidth: "1280px",
          margin: "0 auto",
          padding: "24px",
          backgroundColor: "#F7F5E9",
          display: "flex",
          flexDirection: "column",
          fontFamily:
            'Satoshi, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}
      >
      {[0, 1, 2].map((calculatorIndex) => {
        const isPrimary = calculatorIndex === 0;
        const model = getCalculatorModel(calculatorIndex);

        const {
          startAmount,
          setStartAmount,
          startAge,
          setStartAge,
          childAge,
          setChildAge,
          phase1MonthlyDeposit,
          setPhase1MonthlyDeposit,
          phase1Years,
          setPhase1Years,
          isCalculatorExpanded,
          setIsCalculatorExpanded,
          investmentHorizon,
          setInvestmentHorizon,
          phase2MonthlyDeposit,
          setPhase2MonthlyDeposit,
          phase2EndYear,
          setPhase2EndYear,
          phase3MonthlyDeposit,
          setPhase3MonthlyDeposit,
          phase3EndYear,
          setPhase3EndYear,
          phase4MonthlyDeposit,
          setPhase4MonthlyDeposit,
          phase4EndYear,
          setPhase4EndYear,
          phase5MonthlyDeposit,
          setPhase5MonthlyDeposit,
          phase5EndYear,
          setPhase5EndYear,
          phase6MonthlyDeposit,
          setPhase6MonthlyDeposit,
          phase6EndYear,
          setPhase6EndYear,
          startDepositsInYear2,
          setStartDepositsInYear2,
          isOneTimeExtrasExpanded,
          setIsOneTimeExtrasExpanded,
          oneTimeExtras,
          updateOneTimeExtra,
          profile,
          setProfile,
          finalBalanceCurrent,
          calculationDataCurrent,
          chartContainerRefCurrent,
          hoveredPointCurrent,
          tooltipAnchorCurrent,
          setHoveredIndexCurrent,
          barYearTicksCurrent,
          worstCaseBalanceCurrent,
          bestCaseBalanceCurrent
        } = model;
        const isNextGeneration = calculatorIndex === 2;
        const visiblePhaseCount = isNextGeneration ? visibleNextGenerationPhaseCount : isPrimary ? visibleFreeWealthPhaseCount : visiblePensionPhaseCount;
        const setVisiblePhaseCount = isNextGeneration ? setVisibleNextGenerationPhaseCount : isPrimary ? setVisibleFreeWealthPhaseCount : setVisiblePensionPhaseCount;
        const visibleExtraCount = isNextGeneration ? visibleNextGenerationExtraCount : isPrimary ? visibleFreeWealthExtraCount : visiblePensionExtraCount;
        const setVisibleExtraCount = isNextGeneration ? setVisibleNextGenerationExtraCount : isPrimary ? setVisibleFreeWealthExtraCount : setVisiblePensionExtraCount;
        const durationInputs = isNextGeneration ? nextGenerationDurationInputs : isPrimary ? freeWealthDurationInputs : pensionDurationInputs;
        const setDurationInputs = isNextGeneration ? setNextGenerationDurationInputs : isPrimary ? setFreeWealthDurationInputs : setPensionDurationInputs;
        const setPanelExtras = isNextGeneration ? setOneTimeExtras3 : isPrimary ? setOneTimeExtras : setOneTimeExtras2;
        const startAmountMax = isPrimary || isNextGeneration ? 5000000 : 1000000;
        const hasAccountTabs = isPrimary || isNextGeneration;
        const panelAccounts = isNextGeneration ? nextGenerationAccounts : freeWealthAccounts;
        const panelActiveAccount = isNextGeneration ? activeNextGenerationAccount : activeFreeWealthAccount;
        const panelAccount = panelAccounts[panelActiveAccount];
        const setPanelAccounts = isNextGeneration ? setNextGenerationAccounts : setFreeWealthAccounts;
        const choosePanelAccount = isNextGeneration ? chooseNextGenerationAccount : chooseFreeWealthAccount;
        const addPanelAccount = isNextGeneration ? addNextGenerationAccount : addFreeWealthAccount;
        const panelColors = isNextGeneration ? NEXT_GENERATION_COLORS : ACCOUNT_COLORS;
        const startAmountFill = startAmountMax === 0 ? 0 : (startAmount / startAmountMax) * 100;
        const phase2MinYear = phase1Years;
        const phase2FillPercentage =
          investmentHorizon - phase2MinYear === 0
            ? 0
            : ((phase2EndYear - phase2MinYear) / (investmentHorizon - phase2MinYear)) * 100;
        const phase3MinYear = phase2EndYear;
        const phase3FillPercentage =
          investmentHorizon - phase3MinYear === 0
            ? 0
            : ((phase3EndYear - phase3MinYear) / (investmentHorizon - phase3MinYear)) * 100;
        const phase4MinYear = phase3EndYear;
        const phase4FillPercentage =
          investmentHorizon - phase4MinYear === 0
            ? 0
            : ((phase4EndYear - phase4MinYear) / (investmentHorizon - phase4MinYear)) * 100;
        const phase5MinYear = phase4EndYear;
        const phase5FillPercentage =
          investmentHorizon - phase5MinYear === 0
            ? 0
            : ((phase5EndYear - phase5MinYear) / (investmentHorizon - phase5MinYear)) * 100;
        const phase6MinYear = phase5EndYear;
        const phase6FillPercentage =
          investmentHorizon - phase6MinYear === 0
            ? 0
            : ((phase6EndYear - phase6MinYear) / (investmentHorizon - phase6MinYear)) * 100;
        const primaryPhaseRows = [
              { label: "Fase 1", start: 0, end: phase1Years, amount: phase1MonthlyDeposit, setEnd: setPhase1Years, setAmount: setPhase1MonthlyDeposit },
              { label: "Fase 2", start: phase1Years, end: phase2EndYear, amount: phase2MonthlyDeposit, setEnd: setPhase2EndYear, setAmount: setPhase2MonthlyDeposit },
              { label: "Fase 3", start: phase2EndYear, end: phase3EndYear, amount: phase3MonthlyDeposit, setEnd: setPhase3EndYear, setAmount: setPhase3MonthlyDeposit },
              { label: "Fase 4", start: phase3EndYear, end: phase4EndYear, amount: phase4MonthlyDeposit, setEnd: setPhase4EndYear, setAmount: setPhase4MonthlyDeposit },
              { label: "Fase 5", start: phase4EndYear, end: phase5EndYear, amount: phase5MonthlyDeposit, setEnd: setPhase5EndYear, setAmount: setPhase5MonthlyDeposit },
              { label: "Fase 6", start: phase5EndYear, end: phase6EndYear, amount: phase6MonthlyDeposit, setEnd: setPhase6EndYear, setAmount: setPhase6MonthlyDeposit }
            ];
        const removeFreeWealthPhase = (index) => {
          const remaining = primaryPhaseRows
            .filter((_, rowIndex) => rowIndex !== index)
            .map((phase) => ({
              amount: phase.amount,
              months: Math.max(0, Math.round((phase.end - phase.start) * 12))
            }));
          remaining.push({ amount: 0, months: 0 });
          let endMonth = 0;
          primaryPhaseRows.forEach((phase, rowIndex) => {
            endMonth += remaining[rowIndex].months;
            phase.setAmount(remaining[rowIndex].amount);
            phase.setEnd(endMonth / 12);
          });
          setDurationInputs(Array(6).fill(""));
          setVisiblePhaseCount((count) => Math.max(1, count - 1));
        };
        const removeFreeWealthExtra = (index) => {
          setPanelExtras((entries) => [
            ...entries.filter((_, rowIndex) => rowIndex !== index),
            { amount: 0, year: 0, month: 0 }
          ]);
          setVisibleExtraCount((count) => Math.max(1, count - 1));
        };

        return (
      <div
        key={`calculator-${calculatorIndex}`}
        style={{
          marginTop: calculatorIndex === 0 ? "0" : "32px",
          backgroundColor: "#f5f2e9",
          borderRadius: "10px",
          border: "1px solid #d6d1c2",
          padding: "24px"
        }}
      >
        <div
          style={{
            display: "flex",
            gap: "32px",
            flexDirection: isDesktop ? "row" : "column",
            alignItems: "center",
            marginBottom: isDesktop ? "18px" : "14px"
          }}
        >
          <div style={{ width: isDesktop ? "40%" : "100%", display: "flex", justifyContent: "center" }}>
            <div
              style={{
                fontSize: isDesktop ? "42px" : "30px",
                lineHeight: 1.05,
                fontWeight: 700,
                color: "#0d2a28",
                textAlign: "center"
              }}
            >
              {calculatorIndex === 0
                ? "Vrij Vermogen"
                : calculatorIndex === 1
                  ? "Pensioen vermogen"
                  : "Next Generation vermogen"}
            </div>
          </div>
          <div style={{ width: isDesktop ? "60%" : "100%", display: "flex", justifyContent: "center" }}>
            <div
              style={{
                backgroundColor: "#032c2c",
                border: "2px solid #cfb455",
                borderRadius: "14px",
                textAlign: "center",
                padding: "14px 20px 16px",
                minWidth: "246px"
              }}
            >
              <div
                style={{
                  fontSize: "13px",
                  color: "#e7efea",
                  marginBottom: "8px",
                  textTransform: "uppercase",
                  letterSpacing: "0.35px"
                }}
              >
                Verwacht eindresultaat*
              </div>
              <div
                style={{
                  fontSize: "41px",
                  fontWeight: 700,
                  color: "#eff6f1",
                  lineHeight: 1
                }}
              >
                {formatCurrency(finalBalanceCurrent)}
                <span style={{ fontSize: "20px", verticalAlign: "top" }}>*</span>
              </div>
            </div>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            gap: "32px",
            flexDirection: isDesktop ? "row" : "column",
            alignItems: "flex-start"
          }}
        >
        {/* Left Panel - Input Controls (40% on desktop) */}
        <div
          className="free-wealth-panel-shell"
          style={{
            width: isDesktop ? "40%" : "100%",
            backgroundColor: "#F7F5E9",
            borderRadius: "8px",
            padding: "32px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
            marginBottom: isDesktop ? "0" : "32px"
          }}
        >
          <div className="free-wealth-input-panel" aria-label={isPrimary ? "Invoer Vrij Vermogen" : isNextGeneration ? "Invoer Next Generation" : "Invoer Pensioen vermogen"} key={hasAccountTabs ? panelAccount.id : "pension"}>
              {hasAccountTabs && <>
              <div className="free-wealth-account-tabs" role="group" aria-label={isNextGeneration ? "Next Generation rekeningen" : "Vrij Vermogen rekeningen"}>
                {panelAccounts.map((account, index) => (
                  <button key={account.id} type="button" aria-pressed={panelActiveAccount === index}
                    onClick={() => choosePanelAccount(index)}>
                    <i style={{ background: panelColors[index] }} />{account.name || `Rekening ${index + 1}`}
                  </button>
                ))}
                {panelAccounts.length < 2 && <button type="button" onClick={addPanelAccount}>+ Rekening</button>}
              </div>
              <label className="free-wealth-account-name">
                Naam rekening
                <input aria-label="Naam rekening" maxLength={30} value={panelAccount.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setPanelAccounts((accounts) => accounts.map((account, index) =>
                      index === panelActiveAccount ? { ...account, name } : account));
                  }}
                  onBlur={() => {
                    if (!panelAccount.name.trim()) {
                      setPanelAccounts((accounts) => accounts.map((account, index) =>
                        index === panelActiveAccount ? { ...account, name: `Rekening ${index + 1}` } : account));
                    }
                  }} />
              </label>
              </>}
              {!hasAccountTabs && (
                <label className="free-wealth-account-name">
                  Naam rekening
                  <input aria-label="Naam rekening" maxLength={30} value={pensionAccountName}
                    onChange={(event) => setPensionAccountName(event.target.value)}
                    onBlur={() => {
                      if (!pensionAccountName.trim()) setPensionAccountName("Pensioen");
                    }} />
                </label>
              )}
              <section className="free-wealth-input-section">
                <h3>Startpositie</h3>
                <div className="free-wealth-input-row free-wealth-start-row">
                  <label>Startbedrag</label>
                  <span className="free-wealth-input-prefix">€</span>
                  <FreeWealthNumberInput className="free-wealth-amount-input" aria-label="Startbedrag" money max={startAmountMax} value={startAmount} onChange={setStartAmount} />
                  <output>{formatCurrency(startAmount)}</output>
                </div>
                <div className="free-wealth-input-row free-wealth-start-row">
                  <label>Startleeftijd</label>
                  <FreeWealthNumberInput className="free-wealth-short-input" aria-label={isNextGeneration ? "Startleeftijd kind" : "Startleeftijd"} min={isNextGeneration ? 0 : 18} max={isNextGeneration ? 17 : 50} value={startAge} onChange={setStartAge} />
                  <span className="free-wealth-input-unit">jaar</span>
                  <output>{startAge} jaar</output>
                </div>
                {isNextGeneration && <p className="next-generation-age-note">Leeftijd van het kind. De levensloop volgt de leeftijd van de sporter.</p>}
              </section>

              <section className="free-wealth-input-section">
                <h3>Inleg p/m</h3>
                {primaryPhaseRows.slice(0, visiblePhaseCount).map((phase, index) => {
                  const duration = Math.max(0, phase.end - phase.start);
                  const displayDuration = durationInputs[index] || formatPhaseDuration(duration);
                  const updateDuration = (rawValue) => {
                    setDurationInputs((previous) => previous.map((value, rowIndex) => (rowIndex === index ? rawValue : value)));
                  };
                  const commitDuration = () => {
                    const durationMonths = parsePhaseDuration(durationInputs[index]);
                    if (durationMonths != null) {
                      phase.setEnd(Math.min(investmentHorizon, phase.start + durationMonths / 12));
                    }
                    setDurationInputs((previous) => previous.map((value, rowIndex) => (rowIndex === index ? "" : value)));
                  };
                  return (
                    <div className="free-wealth-phase-row" key={phase.label}>
                      <div className="free-wealth-input-row free-wealth-phase-input">
                        <label>{phase.label}</label>
                        <span className="free-wealth-input-prefix">€</span>
                        <FreeWealthNumberInput className="free-wealth-amount-input" aria-label={`${phase.label} maandinleg`} money max={MAX_MONTHLY_DEPOSIT} value={phase.amount} onChange={phase.setAmount} />
                        <span className="free-wealth-duration-label">Duur</span>
                        <input className="free-wealth-duration-input" type="text" inputMode="numeric" value={displayDuration} onChange={(e) => updateDuration(e.target.value)} onBlur={commitDuration} aria-label={`${phase.label} duur in jaren en maanden`} />
                        <output><strong>{formatCurrency(phase.amount)} p/m</strong><span>{formatPhaseDurationSummary(duration)}</span></output>
                      </div>
                      {index > 0 && (
                        <button type="button" className="free-wealth-remove-button" onClick={() => removeFreeWealthPhase(index)} aria-label={`Verwijder fase ${index + 1}`}>
                          <span aria-hidden="true">×</span> Verwijderen
                        </button>
                      )}
                    </div>
                  );
                })}
                {visiblePhaseCount < primaryPhaseRows.length && <button type="button" className="free-wealth-add-button" onClick={() => setVisiblePhaseCount((count) => count + 1)} aria-label="Voeg een inlegfase toe">+</button>}
              </section>

              <section className="free-wealth-input-section">
                <h3>Eenmalige extra inleg</h3>
                {oneTimeExtras.slice(0, visibleExtraCount).map((entry, index) => (
                  <div className="free-wealth-phase-row" key={`extra-${index}-${entry.year}-${entry.month}`}>
                    <div className="free-wealth-input-row free-wealth-phase-input">
                      <label>Bedrag {index + 1}</label>
                      <span className="free-wealth-input-prefix">€</span>
                      <FreeWealthNumberInput className="free-wealth-amount-input" aria-label={`Bedrag ${index + 1} eenmalige inleg`} money max={5000000} value={entry.amount} onChange={(amount) => updateOneTimeExtra(index, "amount", amount)} />
                      <span className="free-wealth-duration-label">Moment</span>
                      <input className="free-wealth-moment-input" type="text" inputMode="numeric" defaultValue={`${entry.year},${entry.month}`} onBlur={(e) => {
                        const match = e.target.value.trim().match(/^(\d{1,2}),(\d{1,2})$/);
                        if (match && Number(match[1]) === 0 && Number(match[2]) === 0) {
                          setPanelExtras((entries) => entries.map((row, rowIndex) => rowIndex === index ? { ...row, year: 0, month: 0 } : row));
                          e.target.value = "0,0";
                        } else if (match) {
                          updateOneTimeExtra(index, "year", match[1]);
                          updateOneTimeExtra(index, "month", match[2]);
                        } else {
                          e.target.value = `${entry.year},${entry.month}`;
                        }
                      }} aria-label={`Bedrag ${index + 1} moment: jaar,maand`} />
                      <output><strong>{formatCurrency(entry.amount)}</strong><span>{entry.year === 0 && entry.month === 0 ? "Moment nog niet ingesteld" : `Jaar ${entry.year}, maand ${entry.month}`}</span></output>
                    </div>
                    {index > 0 && (
                      <button type="button" className="free-wealth-remove-button" onClick={() => removeFreeWealthExtra(index)} aria-label={`Verwijder bedrag ${index + 1}`}>
                        <span aria-hidden="true">×</span> Verwijderen
                      </button>
                    )}
                  </div>
                ))}
                {visibleExtraCount < oneTimeExtras.length && <button type="button" className="free-wealth-add-button" onClick={() => setVisibleExtraCount((count) => count + 1)} aria-label="Voeg een eenmalige extra inleg toe">+</button>}
              </section>

              <div className="free-wealth-controls-footer">
                <label className="free-wealth-checkbox"><input type="checkbox" checked={startDepositsInYear2} onChange={(e) => setStartDepositsInYear2(e.target.checked)} />Start maandinleg vanaf jaar 2</label>
                <div className="free-wealth-original-horizon">
                  <div><label>Beleggingshorizon</label><span>{investmentHorizon} jaar</span></div>
                  <input aria-label="Beleggingshorizon" type="range" min="1" max="50" step="1" value={investmentHorizon} onChange={(e) => setInvestmentHorizon(Number(e.target.value))} style={{ background: `linear-gradient(to right, #D2BB5D 0%, #D2BB5D ${((investmentHorizon - 1) / 49) * 100}%, #E5E7EB ${((investmentHorizon - 1) / 49) * 100}%, #E5E7EB 100%)` }} />
                  <div className="free-wealth-slider-limits"><span>1 jaar</span><span>50 jaar</span></div>
                </div>
                <div className="free-wealth-original-portfolio">
                  <label>Portefeuille</label>
                  <select value={profile} onChange={(e) => setProfile(e.target.value)}><option value="Behouden">Behouden</option><option value="Gedreven">Gedreven</option><option value="Ambitieus">Ambitieus</option></select>
                </div>
              </div>
            </div>
        </div>

        {/* Right Panel - Results (60% on desktop) */}
        <div
          style={{
            width: isDesktop ? "60%" : "100%",
            position: "relative"
          }}
        >
          {/* Chart */}
          <div
            style={{
              backgroundColor: "#F7F5E9",
              borderRadius: "8px",
              padding: "24px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
              height: "100%"
            }}
          >
              <div className="free-wealth-chart-heading">
                <p>{!hasAccountTabs
                  ? `${pensionAccountName} · ${profile} · ${investmentHorizon} jaar · tot ${startAge + investmentHorizon} jaar`
                  : isNextGeneration
                  ? `${panelAccount.name} · ${profile} · ${investmentHorizon} jaar · tot ${startAge + investmentHorizon} jaar`
                  : `${panelAccount.name} · ${profile} · tot ${startAge + investmentHorizon} jaar`}</p>
              </div>
            <div style={{ height: "450px", position: "relative" }} ref={chartContainerRefCurrent}>
              <div
                style={{
                  position: "absolute",
                  inset: "24px 28px 78px 72px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                  zIndex: 0
                }}
              >
                <svg
                  viewBox="0 0 400 400"
                  aria-hidden="true"
                  preserveAspectRatio="xMidYMid meet"
                  style={{ width: "82%", height: "82%", maxWidth: "360px", opacity: 0.09 }}
                >
                  <path
                    d="M194 18c106 0 192 86 192 192v172H194C88 382 2 296 2 190S88 18 194 18z"
                    fill="#0D2A28"
                  />
                  <circle cx="190" cy="210" r="78" fill="none" stroke="#F7F5E9" strokeWidth="42" />
                  <line x1="270" y1="210" x2="270" y2="306" stroke="#F7F5E9" strokeWidth="42" strokeLinecap="round" />
                </svg>
              </div>
              {hoveredPointCurrent && tooltipAnchorCurrent ? (
                <AnchoredBarTooltip
                  point={hoveredPointCurrent}
                  label={hoveredPointCurrent.year}
                  left={tooltipAnchorCurrent.left}
                  top={tooltipAnchorCurrent.top}
                  formatCurrency={formatCurrency}
                />
              ) : null}
              <div style={{ position: "relative", zIndex: 1, height: "100%" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={calculationDataCurrent}
                    margin={{ top: 20, right: 30, left: 20, bottom: 40 }}
                    onMouseLeave={() => setHoveredIndexCurrent(null)}
                  >
                    <defs>
                      <linearGradient id="whiteGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity={1} />
                        <stop offset="50%" stopColor="#fafafa" stopOpacity={1} />
                        <stop offset="100%" stopColor="#f5f5f5" stopOpacity={1} />
                      </linearGradient>
                      <linearGradient id="darkGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#0D2A28" stopOpacity={1} />
                        <stop offset="50%" stopColor="#1a3b37" stopOpacity={1} />
                        <stop offset="100%" stopColor="#0D2A28" stopOpacity={1} />
                      </linearGradient>
                      <linearGradient id="goldGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#D2BB5D" stopOpacity={1} />
                        <stop offset="50%" stopColor="#e0cc73" stopOpacity={1} />
                        <stop offset="100%" stopColor="#D2BB5D" stopOpacity={1} />
                      </linearGradient>
                    </defs>
                    <XAxis
                      dataKey="year"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: investmentHorizon >= 26 ? 10 : 12, fill: "#6B7280" }}
                      label={{
                        value: "Jaren",
                        position: "insideBottom",
                        offset: -10,
                        style: { textAnchor: "middle", fill: "#6B7280" }
                      }}
                      ticks={barYearTicksCurrent}
                      interval={0}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "#6B7280" }}
                      tickFormatter={formatCurrencyShort}
                      width={70}
                    />
                    <Bar
                      dataKey="initialBalance"
                      stackId="stack"
                      fill="url(#whiteGradient)"
                      stroke="#D1D5DB"
                      strokeWidth={1}
                      radius={[0, 0, 4, 4]}
                      onMouseOver={(_, index) => setHoveredIndexCurrent(index)}
                    />
                    <Bar
                      dataKey="deposits"
                      stackId="stack"
                      fill="url(#darkGradient)"
                      radius={[0, 0, 0, 0]}
                      onMouseOver={(_, index) => setHoveredIndexCurrent(index)}
                    />
                    <Bar
                      dataKey="interest"
                      stackId="stack"
                      fill="url(#goldGradient)"
                      radius={[4, 4, 0, 0]}
                      onMouseOver={(_, index) => setHoveredIndexCurrent(index)}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Legend */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", marginTop: "16px", fontSize: "14px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    borderRadius: "50%",
                    backgroundColor: "#ffffff",
                    border: "1px solid #D1D5DB"
                  }}
                ></div>
                <span>Startbedrag</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    borderRadius: "50%",
                    backgroundColor: "#0D2A28"
                  }}
                ></div>
                <span>Periodieke inleg</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div
                  style={{
                    width: "12px",
                    height: "12px",
                    borderRadius: "50%",
                    backgroundColor: "#D2BB5D"
                  }}
                ></div>
                <span>Rendement</span>
              </div>
            </div>

            {/* Disclaimer */}
            <div
              style={{
                marginTop: "12px",
                fontSize: "11px",
                color: "#4B5563",
                lineHeight: "1.4"
              }}
            >
              *Dit is het gemiddelde resultaat. Ook mindere en betere scenario&apos;s zijn mogelijk waarbij het
              resultaat waarschijnlijk tussen {formatCurrency(worstCaseBalanceCurrent)} en{" "}
              {formatCurrency(bestCaseBalanceCurrent)} zal liggen. Voor details en achtergronden zie onze FAQ
              <br />
              **Deze rekentool laat de te verwachten netto € resultaten zien, dus na aftrek van de kosten.
            </div>
          </div>
        </div>
      </div>
      {isPrimary && isCalculatorExpanded && (
        <section
          style={{
            marginTop: "20px",
            background: "#0d2a28",
            color: "#eaf2ef",
            borderRadius: "8px",
            border: "1px solid rgba(210,187,93,0.35)",
            padding: "18px",
            boxSizing: "border-box",
            maxWidth: "100%"
          }}
        >
          <h3 style={{ margin: 0, fontSize: "28px", lineHeight: "1.1" }}>
            De cijfers <em>spreken</em>
          </h3>
          <p style={{ marginTop: "8px", marginBottom: "14px", fontSize: "14px", lineHeight: "1.45", color: "#d2ddd8" }}>
            Deze grafiek laat zien hoe je portefeuille zou zijn gegroeid wanneer je de afgelopen jaren belegd zou
            hebben zoals Animo dat nu mogelijk maakt.
          </p>
          <div style={{ marginTop: "6px", height: "320px" }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={showcaseGraph.data} margin={{ top: 16, right: 26, left: 18, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.12)" />
                <XAxis
                  type="number"
                  dataKey="yearValue"
                  domain={[2017, 2025]}
                  ticks={[2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]}
                  padding={{ left: 6, right: 14 }}
                  axisLine={{ stroke: "rgba(255,255,255,0.22)" }}
                  tickLine={false}
                  tick={{ fill: "#d2ddd8", fontSize: 12 }}
                  tickFormatter={(value) => `${value}`}
                  allowDecimals={false}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#d2ddd8", fontSize: 12 }}
                  tickFormatter={(value) => Math.round(value).toLocaleString("nl-NL")}
                />
                <Line type="monotone" dataKey="balance" stroke="#d9bf56" strokeWidth={3} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
      </div>
        );
      })}

      <section
        style={{
          order: -1,
          marginTop: "0",
          marginBottom: "32px",
          backgroundColor: "#f5f2e9",
          borderRadius: "10px",
          border: "1px solid #d6d1c2",
          padding: "24px"
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: "28px" }}>Levensloop topsporter</h2>
        </div>

        <div style={{ marginTop: "16px", border: "1px solid #ded8c7", borderRadius: "8px", background: "#fbf9f1", padding: "12px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
            {[
              { key: "week", label: "Week" },
              { key: "career", label: "Carrière" },
              { key: "full", label: "Volledig" }
            ].map((mode) => (
              <button
                key={mode.key}
                type="button"
                onClick={() => setLifelineZoomMode(mode.key)}
                style={{
                  border: `1px solid ${subtleOverlayTextColor}`,
                  color: subtleOverlayTextColor,
                  backgroundColor: lifelineZoomMode === mode.key ? "rgba(0,0,0,0.08)" : "transparent",
                  borderRadius: "4px",
                  padding: "3px 8px",
                  fontSize: "11px",
                  lineHeight: 1.2,
                  cursor: "pointer"
                }}
              >
                {mode.label}
              </button>
            ))}
          </div>
          <div ref={lifelineChartContainerRef} style={{ height: "300px", position: "relative" }}>
            {lifelineZoomMode === "full" && lifelineCareerStartMarkerLeft != null && (
              <div
                role="slider"
                aria-label="Start carrièreleeftijd"
                aria-valuemin={18}
                aria-valuemax={Math.max(18, careerEndAge - 1)}
                aria-valuenow={careerStartAge}
                onMouseDown={(event) => {
                  event.preventDefault();
                  setIsDraggingCareerStartAge(true);
                }}
                style={{
                  position: "absolute",
                  left: `${lifelineCareerStartMarkerLeft - 8}px`,
                  top: "18px",
                  bottom: "18px",
                  width: "16px",
                  cursor: "ew-resize",
                  zIndex: 4
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "0",
                    bottom: "0",
                    transform: "translateX(-50%)",
                    borderLeft: "2px dashed rgba(17,24,39,0.35)"
                  }}
                />
              </div>
            )}
            {lifelineZoomMode === "full" && lifelineCareerEndMarkerLeft != null && (
              <div
                role="slider"
                aria-label="Einde carrièreleeftijd"
                aria-valuemin={careerStartAge + 1}
                aria-valuemax={50}
                aria-valuenow={careerEndAge}
                onMouseDown={(event) => {
                  event.preventDefault();
                  setIsDraggingCareerEndAge(true);
                }}
                style={{
                  position: "absolute",
                  left: `${lifelineCareerEndMarkerLeft - 8}px`,
                  top: "18px",
                  bottom: "18px",
                  width: "16px",
                  cursor: "ew-resize",
                  zIndex: 4
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "0",
                    bottom: "0",
                    transform: "translateX(-50%)",
                    borderLeft: "2px dashed rgba(17,24,39,0.35)"
                  }}
                />
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={lifelineChartView.data}
                margin={{ top: 18, right: 16, left: 0, bottom: 18 }}
                onMouseLeave={() => setHoveredLifelineSeriesKey(null)}
              >
                <CartesianGrid stroke="#e5e2d8" vertical={false} />
                {lifelineZoomMode !== "week" && hasAowIncome && (() => {
                  const visibleStart = Math.max(aowAge, lifelineChartView.xDomain[0]);
                  const visibleEnd = Math.min(lifelineChartView.xDomain[1], lifeline.maxAge);
                  return visibleEnd > visibleStart ? (
                    <ReferenceArea
                      x1={visibleStart}
                      x2={visibleEnd}
                      y1={0}
                      y2={lifeline.aowAnnualIncome}
                      fill="#c0c0c0"
                      fillOpacity={0.32}
                      strokeOpacity={0}
                    />
                  ) : null;
                })()}
                {lifelineVisiblePhases.map((phase) => {
                  const visibleStart = Math.max(phase.start, lifelineChartView.xDomain[0]);
                  const visibleEnd = Math.min(phase.end, lifelineChartView.xDomain[1]);
                  return visibleEnd > visibleStart ? (
                    <ReferenceArea
                      key={`phase-${phase.key}`}
                      x1={visibleStart}
                      x2={visibleEnd}
                      fill={phase.color}
                      strokeOpacity={0}
                    />
                  ) : null;
                })}
                {lifelineZoomMode !== "week" &&
                  lifelineFreeWealthPayoutAreas.map((range, idx) => {
                    const visibleStart = Math.max(range.start, lifelineChartView.xDomain[0]);
                    const visibleEnd = Math.min(range.end, lifelineChartView.xDomain[1]);
                    return visibleEnd > visibleStart ? (
                      <ReferenceArea
                        key={`vrij-payout-area-${idx}`}
                        x1={visibleStart}
                        x2={visibleEnd}
                        fill="rgba(210,187,93,0.13)"
                        strokeOpacity={0}
                      />
                    ) : null;
                  })}
                {lifelinePhaseBoundaries.map((marker) => (
                  <ReferenceLine key={`marker-${marker}`} x={marker} stroke="#8a8a8a" strokeDasharray="3 4" />
                ))}
                {lifelineChartView.showWeekNote && (
                  <>
                    <ReferenceLine
                      segment={[
                        { x: 6, y: 0 },
                        { x: 6, y: lifelineChartView.weekMarkerTopValue }
                      ]}
                      stroke="#111827"
                      strokeWidth={2}
                    />
                    <ReferenceDot
                      x={6}
                      y={lifelineChartView.weekMarkerTopValue}
                      r={0}
                      ifOverflow="extendDomain"
                      label={{
                        value: "Eerstvolgende wedstrijd",
                        position: "top",
                        fill: "#111827",
                        fontSize: 14,
                        fontWeight: 700
                      }}
                    />
                  </>
                )}
                <XAxis
                  type="number"
                  dataKey={lifelineChartView.xDataKey}
                  domain={lifelineChartView.xDomain}
                  ticks={lifelineChartView.xTicks}
                  padding={lifelineZoomMode === "week" ? { left: 0, right: 14 } : undefined}
                  tick={{ fontSize: 11, fill: "#4b5563" }}
                  axisLine={{ stroke: "#d8d2bf" }}
                  tickLine={false}
                  tickFormatter={lifelineChartView.xTickFormatter}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#4b5563" }}
                  tickFormatter={formatCurrencyShort}
                  domain={[0, lifelineYAxisMax]}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  cursor={{ stroke: "#9ca3af", strokeDasharray: "3 4" }}
                  content={
                    <LifelineHoverTooltip
                      formatCurrency={formatCurrency}
                      zoomMode={lifelineZoomMode}
                      activeSeriesKey={hoveredLifelineSeriesKey}
                      focusedSeriesKey={activeScenarioBandKey}
                      focusedScenarioMode={activeScenarioFocusMode}
                      accountNames={freeWealthAccounts.map((account) => account.name)}
                      nextGenerationNames={nextGenerationAccounts.map(account => account.name)}
                    />
                  }
                />
                {freeWealthAccounts.map((account, index) => {
                  const key = index === 0 ? "vva" : "vva2";
                  return accountProjections[index].expected > 0 && lifelineZoomMode === "full" && activeScenarioBandKey === key && (
                    <React.Fragment key={account.id}>
                      <Area type="monotone" dataKey={key + "Low"} stackId={key + "Band"} stroke="none" fillOpacity={0} />
                      <Area type="monotone" dataKey={key + "Band"} stackId={key + "Band"} stroke="none" fill={ACCOUNT_COLORS[index]} fillOpacity={0.16} />
                      <Line type="linear" dataKey={key + "Example"} stroke={ACCOUNT_COLORS[index]} strokeWidth={2} strokeDasharray="5 5" dot={false}
                        hide={activeScenarioFocusMode !== "motion"} onMouseMove={() => setHoveredLifelineSeriesKey(key)} />
                    </React.Fragment>
                  );
                })}
                {lifelineZoomMode === "full" && showLifelinePensioenLine && activeScenarioBandKey === "pensioen" && (
                  <>
                    <Area type="monotone" dataKey="pensioenLow" stackId="pensioenBand" stroke="none" fillOpacity={0} />
                    <Area
                      type="monotone"
                      dataKey="pensioenBand"
                      stackId="pensioenBand"
                      stroke="none"
                      fill="#6672a8"
                      fillOpacity={0.14}
                    />
                    <Line
                      type="linear"
                      dataKey="pensioenExample"
                      stroke="#6672a8"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                      opacity={activeScenarioFocusMode === "motion" ? 0.8 : 0}
                      hide={activeScenarioFocusMode !== "motion"}
                      onMouseMove={() => setHoveredLifelineSeriesKey("pensioen")}
                    />
                  </>
                )}
                {showLifelineCfkLine && (
                  <Line
                    type="monotone"
                    dataKey="cfk"
                    stroke="#0d2a28"
                    strokeWidth={3}
                    dot={false}
                    onMouseMove={() => setHoveredLifelineSeriesKey("cfk")}
                  />
                )}
                {freeWealthAccounts.map((account, index) => {
                  const key = index === 0 ? "vva" : "vva2";
                  return accountProjections[index].expected > 0 && (!isLifelineFocusMode || activeScenarioBandKey === key) && (
                    <Line key={account.id} name={account.name} type="monotone" dataKey={key}
                      stroke={ACCOUNT_COLORS[index]} strokeWidth={3}
                      dot={false} onMouseMove={() => setHoveredLifelineSeriesKey(key)} />
                  );
                })}
                {showLifelinePensioenLine && (
                  <Line
                    type="monotone"
                    dataKey="pensioen"
                    stroke="#6672a8"
                    strokeWidth={3}
                    dot={false}
                    onMouseMove={() => setHoveredLifelineSeriesKey("pensioen")}
                  />
                )}
                {nextGenerationAccounts.map((account, index) => {
                  const key = index === 0 ? "nextgen" : "nextgen2";
                  return nextGenerationProjections[index].expected > 0 && (!isLifelineFocusMode || activeScenarioBandKey === key) && (
                    <Line key={account.id} name={`Next Generation · ${account.name}`} type="monotone" dataKey={key}
                      stroke={NEXT_GENERATION_COLORS[index]} strokeWidth={3} dot={false}
                      onMouseMove={() => setHoveredLifelineSeriesKey(key)} />
                  );
                })}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {lifelineVisiblePhases.length > 0 && (
            <div style={{ position: "relative", marginTop: "4px", height: "40px" }}>
              {lifelineVisiblePhases.map((phase) => {
                const rangeLabel = `(${Math.round(phase.start)}-${Math.round(phase.end)})`;
                const labelPhase =
                  phase.key === "aow" && hasPension
                    ? { ...phase, start: aowAge, end: aowAge + lifeline.pensionPayoutYears }
                    : phase;
                return (
                  <div
                    key={`label-${phase.key}`}
                    style={{
                      position: "absolute",
                      left: getLifelinePhaseLabelLeft(
                        labelPhase,
                        lifelineChartView.xDomain[0],
                        lifelineChartView.xDomain[1]
                      ),
                      transform:
                        phase.key === "aow" && hasPension
                          ? "translate(-50%, 22px)"
                          : "translateX(-50%)",
                      textAlign: "center",
                      fontSize: "13px",
                      color:
                        phase.key === "career"
                          ? "#65c368"
                          : phase.key === "pension"
                            ? "#6672a8"
                            : phase.key === "aow"
                              ? "#8d8d8d"
                              : "#0d2a28",
                      fontWeight: 600,
                      whiteSpace: "nowrap"
                    }}
                  >
                    {phase.key === "cfk" ? (
                      <>
                        <div>CFK uitkering</div>
                        <div style={{ fontSize: "12px", marginTop: "2px" }}>{rangeLabel}</div>
                      </>
                    ) : phase.key === "pension" ? (
                      <div>Pensioen uitkering {rangeLabel}</div>
                    ) : phase.key === "aow" ? (
                      <div>AOW uitkering {rangeLabel}</div>
                    ) : (
                      <div>{phase.label} {rangeLabel}</div>
                    )}
                    {phase.key === "career" && <div style={{ fontSize: "12px", marginTop: "2px" }}>Opbouwfase</div>}
                  </div>
                );
              })}
            </div>
          )}
          <div style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {hasCfk && (
              <button
                type="button"
                onClick={() => setActiveScenarioBandKey((prev) => (prev === "cfk" ? null : "cfk"))}
                style={{
                  border: `1px solid ${subtleOverlayTextColor}`,
                  color: subtleOverlayTextColor,
                  backgroundColor: activeScenarioBandKey === "cfk" ? "rgba(0,0,0,0.08)" : "transparent",
                  borderRadius: "4px",
                  padding: "3px 8px",
                  fontSize: "11px",
                  lineHeight: 1.2,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span style={{ width: "10px", height: "3px", backgroundColor: "#0d2a28", borderRadius: "2px" }} />
                CFK vermogen
              </button>
            )}
            {freeWealthAccounts.map((account, index) => {
              const key = index === 0 ? "vva" : "vva2";
              return accountProjections[index].expected > 0 && (
                <button key={account.id} type="button" onClick={() => cycleScenarioFocus(key)}
                  aria-pressed={activeScenarioBandKey === key}
                  style={{ border: "1px solid #c9c6ba", color: "#4b5563", background: activeScenarioBandKey === key ? "#e9e5d7" : "transparent",
                    borderRadius: "4px", padding: "3px 8px", fontSize: "11px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ width: "14px", borderTop: `3px solid ${ACCOUNT_COLORS[index]}` }} />
                  {freeWealthAccounts.length === 1 ? "Vrij Vermogen Animo" : account.name}
                </button>
              );
            })}
            {nextGenerationAccounts.map((account, index) => {
              const key = index === 0 ? "nextgen" : "nextgen2";
              return nextGenerationProjections[index].expected > 0 && (
                <button key={account.id} type="button" aria-pressed={activeScenarioBandKey === key}
                  onClick={() => setActiveScenarioBandKey(previous => previous === key ? null : key)}
                  style={{ border: "1px solid #c9c6ba", color: "#4b5563", background: activeScenarioBandKey === key ? "#e9e5d7" : "transparent",
                    borderRadius: "4px", padding: "3px 8px", fontSize: "11px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ width: "14px", borderTop: `3px solid ${NEXT_GENERATION_COLORS[index]}` }} />
                  Next Generation · {account.name}
                </button>
              );
            })}
            {hasPension && (
              <button
                type="button"
                onClick={() => cycleScenarioFocus("pensioen")}
                style={{
                  border: `1px solid ${subtleOverlayTextColor}`,
                  color: subtleOverlayTextColor,
                  backgroundColor: activeScenarioBandKey === "pensioen" ? "rgba(0,0,0,0.08)" : "transparent",
                  borderRadius: "4px",
                  padding: "3px 8px",
                  fontSize: "11px",
                  lineHeight: 1.2,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span style={{ width: "10px", height: "3px", backgroundColor: "#6672a8", borderRadius: "2px" }} />
                Pensioen Animo
              </button>
            )}
            {hasAowIncome && (
              <button
                type="button"
                style={{
                  border: `1px solid ${subtleOverlayTextColor}`,
                  color: subtleOverlayTextColor,
                  backgroundColor: "transparent",
                  borderRadius: "4px",
                  padding: "3px 8px",
                  fontSize: "11px",
                  lineHeight: 1.2,
                  cursor: "default",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <span style={{ width: "10px", height: "3px", backgroundColor: "#c0c0c0", borderRadius: "2px" }} />
                AOW uitkering
              </button>
            )}
            <button
              type="button"
              onClick={toggleExamplePreset}
              style={{
                border: `1px solid ${subtleOverlayTextColor}`,
                color: subtleOverlayTextColor,
                backgroundColor: isExamplePresetActive ? "rgba(0,0,0,0.08)" : "transparent",
                borderRadius: "4px",
                padding: "3px 8px",
                fontSize: "11px",
                lineHeight: 1.2,
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                marginLeft: "auto"
              }}
            >
              voorbeeld
            </button>
          </div>
        </div>

        <div
          style={{
            marginTop: "20px",
            display: "grid",
            gap: "16px",
            gridTemplateColumns: isDesktop ? "repeat(4, minmax(0, 1fr))" : "1fr"
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: "8px",
              padding: "12px",
              border: "1px solid #e1dccb"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 700, marginBottom: "10px" }}>
              <span>CFK</span>
              <span style={{ width: "14px", height: "3px", backgroundColor: "#0d2a28", borderRadius: "2px" }} />
            </div>
            <div style={{ fontSize: "12px", color: "#6B7280" }}>Verwacht eindresultaat (bruto - box1)</div>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "6px", marginBottom: "10px" }}>
              {formatCurrency(cfkExpectedEndResult)}
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isDesktop ? "minmax(0, 1fr) minmax(0, 110px)" : "1fr",
                gap: "12px",
                alignItems: "end"
              }}
            >
              <div style={{ minWidth: 0 }}>
                <label style={{ fontSize: "12px", color: "#6B7280" }}>CFK waarde</label>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px", maxWidth: "128px" }}>
                  <span style={{ fontSize: "14px", color: "#111827" }}>€</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatEuroInput(cfkPot)}
                    onChange={(e) => setCfkPot(clampEuro(parseEuroInput(e.target.value), 0, 5000000))}
                    style={{
                      width: "100%",
                      padding: "6px 8px",
                      border: "1px solid #D2BB5D",
                      borderRadius: "6px",
                      fontSize: "14px",
                      outline: "none",
                      backgroundColor: "#fff"
                    }}
                  />
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <label style={{ fontSize: "12px", color: "#6B7280" }}>Rendement % p/j</label>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  value={cfkReturnRate}
                  onChange={(e) => setCfkReturnRate(Number(e.target.value))}
                  style={{
                    width: "100%",
                    maxWidth: "96px",
                    marginTop: "6px",
                    padding: "6px 8px",
                    border: "1px solid #D2BB5D",
                    borderRadius: "6px",
                    fontSize: "14px",
                    outline: "none",
                    backgroundColor: "#fff"
                  }}
                />
              </div>
            </div>
            <div style={{ marginTop: "10px" }}>
              <div style={{ fontSize: "12px", color: "#6B7280" }}>
                Start uitkering: {cfkStartAge} jaar
              </div>
              <label htmlFor="cfk-duration" style={{ fontSize: "12px", color: "#6B7280", marginTop: "8px", display: "block" }}>
                Uitkeringsduur
              </label>
              <input
                id="cfk-duration"
                className="cfk-duration-slider"
                type="range"
                aria-valuetext={formatPhaseDurationSummary(cfkDurationMonths / 12)}
                min={cfkDurationRange.min}
                max={cfkDurationRange.max}
                step="1"
                value={cfkDurationMonths}
                onChange={(e) => setCfkDurationMonths(Number(e.target.value))}
                style={{
                  width: "100%",
                  marginTop: "6px",
                  height: "6px",
                  borderRadius: "4px",
                  background: `linear-gradient(to right, #0d2a28 0%, #0d2a28 ${
                    cfkDurationRange.max === cfkDurationRange.min
                      ? 100
                      : ((cfkDurationMonths - cfkDurationRange.min) / (cfkDurationRange.max - cfkDurationRange.min)) * 100
                  }%, #E5E7EB ${
                    cfkDurationRange.max === cfkDurationRange.min
                      ? 100
                      : ((cfkDurationMonths - cfkDurationRange.min) / (cfkDurationRange.max - cfkDurationRange.min)) * 100
                  }%, #E5E7EB 100%)`,
                  outline: "none",
                  appearance: "none",
                  cursor: "pointer"
                }}
              />
              <div style={{ fontSize: "12px", color: "#6B7280", textAlign: "right" }}>{formatPhaseDurationSummary(cfkDurationMonths / 12)}</div>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e1dccb" }}>
            <button
              type="button"
              onClick={() => setIsFreeWealthInfoModalOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "14px",
                fontWeight: 700,
                marginBottom: "10px",
                border: "none",
                background: "transparent",
                padding: 0,
                cursor: "pointer",
                color: "#111827"
              }}
            >
              <span>Vrij Vermogen Animo</span>
              <span style={{ width: "14px", height: "3px", backgroundColor: "#d2bb5d", borderRadius: "2px" }} />
            </button>
            <div style={{ fontSize: "12px", color: "#6B7280" }}>Verwacht eindresultaat (bruto - box 2 / 3)</div>
            {freeWealthAccounts.length === 1 && <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "6px" }}>
              {formatCurrency(freeWealthExpectedEndResult)}
            </div>}
            {freeWealthAccounts.length > 1 && (
              <div className="free-wealth-card-breakdown">
                {freeWealthAccounts.map((account, index) => (
                  <div key={account.id}>
                    <span><i style={{ background: ACCOUNT_COLORS[index] }} />{account.name}<small>{account.profile} - {account.investmentHorizon} jaar</small></span>
                    <strong>{formatCurrency(accountProjections[index].expected)}</strong>
                  </div>
                ))}
                <label>Uitkeringen en behoudend beleggen voor
                  <select aria-label="Rekening voor uitkeringen" value={activeFreeWealthAccount}
                    onChange={(event) => chooseFreeWealthAccount(Number(event.target.value))}>
                    {freeWealthAccounts.map((account, index) => <option key={account.id} value={index}>{account.name}</option>)}
                  </select>
                </label>
              </div>
            )}
            <label className="free-wealth-tax-system">Belastingstelsel{freeWealthAccounts.length > 1 ? ` · ${currentFreeWealthAccount.name}` : ""}
              <select aria-label="Belastingstelsel Vrij Vermogen" value={currentFreeWealthAccount.taxSystem ?? "box3"}
                onChange={event => bindAccountField("taxSystem")[1](event.target.value)}>
                <option value="box2">Box 2</option><option value="box3">Box 3</option>
              </select>
            </label>
            <div style={{ fontSize: "12px", color: "#6B7280", marginTop: "10px", marginBottom: "6px" }}>Uitkering{freeWealthAccounts.length > 1 ? ` · ${currentFreeWealthAccount.name}` : ""}</div>
            {freeWealthPayouts.map((row, idx) => (
              <div
                key={`free-payout-${idx}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(0, 1fr) 30px 44px 30px 44px",
                  gap: "6px",
                  marginTop: idx === 0 ? 0 : "8px",
                  alignItems: "center",
                  width: "92%"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "14px", color: "#111827" }}>€</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatEuroInput(row.amount)}
                    onChange={(e) => updateFreeWealthPayout(idx, "amount", e.target.value)}
                    style={{
                      width: "100%",
                      padding: "5px 7px",
                      border: "1px solid #D2BB5D",
                      borderRadius: "6px",
                      fontSize: "13px",
                      outline: "none",
                      backgroundColor: "#fff"
                    }}
                  />
                </div>
                <span
                  style={{
                    fontSize: "12px",
                    color: "#6B7280",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100%"
                  }}
                >
                  van
                </span>
                <input
                  type="number"
                  min={startAge}
                  max="95"
                  value={row.fromAge}
                  onChange={(e) => updateFreeWealthPayout(idx, "fromAge", e.target.value)}
                  style={{
                    width: "100%",
                    padding: "5px 4px",
                    border: "1px solid #D2BB5D",
                    borderRadius: "6px",
                    fontSize: "13px",
                    textAlign: "center",
                    outline: "none",
                    backgroundColor: "#fff"
                  }}
                />
                <span
                  style={{
                    fontSize: "12px",
                    color: "#6B7280",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    height: "100%"
                  }}
                >
                  tot
                </span>
                <input
                  type="number"
                  min={row.fromAge}
                  max="95"
                  value={row.toAge}
                  onChange={(e) => updateFreeWealthPayout(idx, "toAge", e.target.value)}
                  style={{
                    width: "100%",
                    padding: "5px 4px",
                    border: "1px solid #D2BB5D",
                    borderRadius: "6px",
                    fontSize: "13px",
                    textAlign: "center",
                    outline: "none",
                    backgroundColor: "#fff"
                  }}
                />
              </div>
            ))}
            <div
              style={{
                marginTop: "10px",
                borderTop: `1px solid ${subtleOverlayTextColor}`,
                width: "100%"
              }}
            />
            <div
              style={{
                marginTop: "10px",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexWrap: "nowrap",
                width: "92%"
              }}
            >
              <label
                style={{
                  fontSize: "12px",
                  color: "#6B7280",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer"
                }}
              >
                <span>Behouden</span>
                <input
                  type="checkbox"
                  checked={freeWealthSwitchToConservative}
                  onChange={(e) => setFreeWealthSwitchToConservative(e.target.checked)}
                  style={{ width: "14px", height: "14px", accentColor: "#D2BB5D", cursor: "pointer" }}
                />
              </label>
              <label
                style={{
                  marginLeft: "12px",
                  fontSize: "12px",
                  color: "#6B7280",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px"
                }}
              >
                <span>vanaf jaar</span>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, investmentHorizon)}
                  step="1"
                  value={freeWealthConservativeFromYear}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) {
                      const clamped = Math.min(Math.max(1, Math.floor(parsed)), Math.max(1, investmentHorizon));
                      setFreeWealthConservativeFromYear(clamped);
                    }
                  }}
                  style={{
                    width: "44px",
                    padding: "5px 6px",
                    border: "1px solid #D2BB5D",
                    borderRadius: "6px",
                    fontSize: "12px",
                    outline: "none",
                    backgroundColor: "#fff"
                  }}
                />
              </label>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e1dccb" }}>
            <button
              type="button"
              onClick={() => setIsPensionInfoModalOpen(true)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "14px",
                fontWeight: 700,
                marginBottom: "10px",
                border: "none",
                background: "transparent",
                padding: 0,
                cursor: "pointer",
                color: "#111827"
              }}
            >
              <span>Pensioen Animo</span>
              <span style={{ width: "14px", height: "3px", backgroundColor: "#6672a8", borderRadius: "2px" }} />
            </button>
            <div style={{ fontSize: "12px", color: "#6B7280" }}>Verwacht eindresultaat (bruto - box1)</div>
            <div style={{ fontSize: "16px", fontWeight: 700, marginTop: "6px" }}>{formatCurrency(pensionExpectedEndResult)}</div>
            <label style={{ fontSize: "12px", color: "#6B7280", marginTop: "10px", display: "block" }}>
              Rendement vanaf uitkering (% p/j)
            </label>
            <input
              type="number"
              min="0"
              max="10"
              step="0.1"
              value={pensionReturnRate}
              onChange={(e) => setPensionReturnRate(Number(e.target.value))}
              style={{
                width: "50%",
                marginTop: "6px",
                padding: "6px 8px",
                border: "1px solid #D2BB5D",
                borderRadius: "6px",
                fontSize: "14px",
                outline: "none",
                backgroundColor: "#fff"
              }}
            />
            <div style={{ fontSize: "12px", color: "#6B7280", marginTop: "10px" }}>
              Start uitkering: {aowAge} jaar
            </div>
            <div style={{ fontSize: "12px", color: "#6B7280", marginTop: "6px" }}>
              Uitkeringsduur: {lifeline.pensionPayoutYears} jaar
            </div>
            <div style={{ fontSize: "12px", color: "#6B7280", marginTop: "6px" }}>
              Jaarlijkse uitkering: {formatCurrency(lifeline.pensionAnnualPayout)}
            </div>
            <div
              style={{
                marginTop: "10px",
                borderTop: `1px solid ${subtleOverlayTextColor}`
              }}
            />
            <div
              style={{
                marginTop: "10px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                flexWrap: "nowrap"
              }}
            >
              <label
                style={{
                  fontSize: "12px",
                  color: "#6B7280",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  cursor: "pointer"
                }}
              >
                <span style={{ width: "14px", height: "3px", backgroundColor: "#c0c0c0", borderRadius: "2px" }} />
                <span>AOW</span>
                <input
                  type="checkbox"
                  checked={pensionAowEnabled}
                  onChange={(e) => setPensionAowEnabled(e.target.checked)}
                  style={{ width: "14px", height: "14px", accentColor: "#D2BB5D", cursor: "pointer" }}
                />
              </label>
              <label
                style={{
                  marginLeft: "14px",
                  fontSize: "12px",
                  color: "#6B7280",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px"
                }}
              >
                <span>jaren in buitenland</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={pensionYearsAbroad}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "") {
                      setPensionYearsAbroad("");
                      return;
                    }
                    const parsed = Number(value);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      setPensionYearsAbroad(String(Math.floor(parsed)));
                    }
                  }}
                  style={{
                    width: "36px",
                    padding: "5px 6px",
                    border: "1px solid #D2BB5D",
                    borderRadius: "6px",
                    fontSize: "12px",
                    outline: "none",
                    backgroundColor: "#fff"
                  }}
                />
              </label>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: "8px", padding: "12px", border: "1px solid #e1dccb" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 700, marginBottom: "10px" }}>
              <span>Next Generation Animo</span>
              <span style={{ width: "14px", height: "3px", backgroundColor: "#ffa07a", borderRadius: "2px" }} />
            </div>
            <div style={{ fontSize: "12px", color: "#6B7280" }}>Verwacht eindresultaat (bruto - box 3)</div>
            <div className="free-wealth-card-breakdown">
              {nextGenerationAccounts.map((account, index) => (
                <div key={account.id}>
                  <span><i style={{ background: NEXT_GENERATION_COLORS[index] }} />{account.name}
                    <small>{account.profile} - {account.investmentHorizon} jaar</small>
                    <small>Kind: {account.startAge} tot {account.startAge + account.investmentHorizon} jaar</small>
                  </span>
                  <strong>{formatCurrency(nextGenerationProjections[index].expected)}</strong>
                </div>
              ))}
            </div>
          </div>

        </div>

        <AdditionalIncomePanel sources={additionalIncomes} onChange={setAdditionalIncomes}
          athleteStartAge={timelineStartAge} NumberInput={FreeWealthNumberInput} />

        <div style={{ marginTop: "24px", display: "grid", gap: "20px" }}>
          <div>
            <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "8px" }}>Inkomensoverzicht per jaar</div>
            <div ref={incomeChartContainerRef} style={{ height: "220px", position: "relative" }}>
              {pinnedIncomePoint && <AnchoredIncomeTooltip point={pinnedIncomePoint} label={pinnedIncomePoint.age}
                formatCurrency={formatCurrency} expanded onClose={() => { setPinnedIncomeIndex(null); setHoveredIncomeIndex(null); }} />}
              {!pinnedIncomePoint && hoveredIncomePoint && incomeTooltipAnchor ? (
                <AnchoredIncomeTooltip
                  point={hoveredIncomePoint}
                  label={hoveredIncomePoint.age}
                  left={incomeTooltipAnchor.left}
                  top={incomeTooltipAnchor.top}
                  formatCurrency={formatCurrency}
                />
              ) : null}
              {hasIncomeCareerPhase && (
                <div
                  style={{
                    position: "absolute",
                    left: getIncomeCareerLabelLeft(),
                    top: "39%",
                    transform: "translate(-50%, -50%)",
                    fontSize: "12px",
                    lineHeight: 1.15,
                    color: subtleOverlayTextColor,
                    textAlign: "center",
                    pointerEvents: "none",
                    zIndex: 2
                  }}
                >
                  <div>Inkomsten</div>
                  <div>uit topsport</div>
                </div>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={incomeChartData}
                  onClick={state => { if (Number.isInteger(state?.activeTooltipIndex) && incomeChartData[state.activeTooltipIndex]) setPinnedIncomeIndex(state.activeTooltipIndex); }}
                  margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                  onMouseLeave={() => setHoveredIncomeIndex(null)}
                >
                  {hasIncomeCareerPhase && (
                    <ReferenceArea
                      x1={incomeCareerPhaseStart}
                      x2={incomeCareerPhaseEnd}
                      fill="rgba(101,195,104,0.18)"
                      strokeOpacity={0}
                    />
                  )}
                  {hasIncomeCareerPhase && (
                    <>
                      <ReferenceLine x={incomeCareerPhaseStart} stroke="#8a8a8a" strokeDasharray="3 4" />
                      <ReferenceLine x={incomeCareerPhaseEnd} stroke="#8a8a8a" strokeDasharray="3 4" />
                    </>
                  )}
                  <XAxis
                    dataKey="age"
                    ticks={incomeChartTicks}
                    interval={0}
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                    tickFormatter={(value) => Math.round(value).toLocaleString("nl-NL")}
                    width={60}
                  />
                  <Bar
                    dataKey="aow"
                    stackId="income"
                    fill="#c0c0c0"
                    onMouseOver={(_, index) => setHoveredIncomeIndex(index)}
                  />
                  <Bar
                    dataKey="pensioen"
                    stackId="income"
                    fill="#6672a8"
                    onMouseOver={(_, index) => setHoveredIncomeIndex(index)}
                  />
                  <Bar dataKey="cfk" stackId="income" fill="#0d2a28" onMouseOver={(_, index) => setHoveredIncomeIndex(index)} />
                  <Bar dataKey="vrij" stackId="income" fill="#d2bb5d" onMouseOver={(_, index) => setHoveredIncomeIndex(index)} />
                  {hasAdditionalIncome && <Bar name="Aanvullend bruto" dataKey="additionalGross" stackId="income" fill={ADDITIONAL_INCOME_COLORS.gross} onMouseOver={(_, index) => setHoveredIncomeIndex(index)} />}
                  {hasAdditionalIncome && <Bar name="Aanvullend netto" dataKey="additionalNet" stackId="income" fill={ADDITIONAL_INCOME_COLORS.net} onMouseOver={(_, index) => setHoveredIncomeIndex(index)} />}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {hasAdditionalIncome && <>
              <div className="additional-income-legend" aria-label="Legenda aanvullende inkomsten">
                <span><i style={{ background: ADDITIONAL_INCOME_COLORS.gross }} />Aanvullend bruto</span>
                <span><i style={{ background: ADDITIONAL_INCOME_COLORS.net }} />Aanvullend netto</span>
              </div>
              <p className="additional-income-chart-note">Bedragen per jaar, bruto/netto zoals ingevoerd. De gestapelde bedragen zijn geen berekend netto besteedbaar inkomen.</p>
            </>}
          </div>
          <div>
            <div style={{ fontSize: "15px", fontWeight: 700, marginBottom: "8px" }}>
              Vermogensoverzicht per jaar
            </div>
            <div ref={potChartContainerRef} style={{ height: "220px", position: "relative" }}>
              {hoveredPotPoint && potTooltipAnchor ? (
                <AnchoredPotTooltip
                  point={hoveredPotPoint}
                  label={hoveredPotPoint.age}
                  left={potTooltipAnchor.left}
                  top={potTooltipAnchor.top}
                  formatCurrency={formatCurrency}
                />
              ) : null}
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={lifeline.potData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                  onMouseLeave={() => setHoveredPotIndex(null)}
                >
                  <XAxis
                    dataKey="age"
                    ticks={lifelineTicks}
                    interval={0}
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#6B7280" }}
                    tickFormatter={(value) => Math.round(value).toLocaleString("nl-NL")}
                    width={60}
                  />
                  <Bar
                    dataKey="pensioen"
                    stackId="pots"
                    fill="#6672a8"
                    onMouseOver={(_, index) => setHoveredPotIndex(index)}
                  />
                  <Bar dataKey="cfk" stackId="pots" fill="#0d2a28" onMouseOver={(_, index) => setHoveredPotIndex(index)} />
                  <Bar dataKey="vrij" stackId="pots" fill="#d2bb5d" onMouseOver={(_, index) => setHoveredPotIndex(index)} />
                  <Bar dataKey="nextgen" stackId="pots" fill="#ffa07a" onMouseOver={(_, index) => setHoveredPotIndex(index)} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      <style>{`
        input[type="range"]::-webkit-slider-thumb {
          appearance: none;
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: #D2BB5D;
          cursor: pointer;
          border: 2px solid #fff;
          box-shadow: 0 2px 4px rgba(0,0,0,0.2);
        }

        input[type="range"]::-moz-range-thumb {
          height: 20px;
          width: 20px;
          border-radius: 50%;
          background: #D2BB5D;
          cursor: pointer;
          border: 2px solid #fff;
          box-shadow: 0 2px 4px rgba(0,0,0,0.2);
          border: none;
        }

        input.cfk-duration-slider::-webkit-slider-thumb {
          background: #0d2a28 !important;
        }

        input.cfk-duration-slider::-moz-range-thumb {
          background: #0d2a28 !important;
        }
      `}</style>
      {isFreeWealthInfoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vrij Vermogen Animo overzicht"
          onClick={() => setIsFreeWealthInfoModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(13,42,40,0.45)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "640px",
              minHeight: "360px",
              backgroundColor: "#ffffff",
              border: "1px solid #e1dccb",
              borderRadius: "12px",
              boxShadow: "0 12px 40px rgba(0,0,0,0.2)",
              padding: "20px"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "20px", fontWeight: 700, color: "#111827" }}>
                <span>Vrij Vermogen Animo</span>
                <span style={{ width: "14px", height: "3px", backgroundColor: "#d2bb5d", borderRadius: "2px" }} />
              </div>
              <button
                type="button"
                onClick={() => setIsFreeWealthInfoModalOpen(false)}
                style={{
                  border: "1px solid #d1d5db",
                  backgroundColor: "#fff",
                  color: "#111827",
                  borderRadius: "8px",
                  width: "34px",
                  height: "34px",
                  lineHeight: "1",
                  fontSize: "20px",
                  cursor: "pointer"
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                minHeight: "270px",
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                backgroundColor: "#f9fafb",
                padding: "16px"
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: "8px",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "10px 12px",
                  marginBottom: "12px"
                }}
              >
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  {currentFreeWealthAccount.name} · Looptijd: {investmentHorizon} jaar
                </div>
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  Portefeuille: {profile}
                </div>
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  Eigen inleg: {formatCurrency(freeWealthOwnContributionTotal)}
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  overflow: "hidden",
                  backgroundColor: "#fff"
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.2fr 1fr 1fr",
                    borderBottom: "1px solid #e5e7eb",
                    backgroundColor: "#f9fafb"
                  }}
                >
                  <div style={{ padding: "10px 12px", fontSize: "12px", color: "#6b7280", fontWeight: 600 }}>
                    Vergelijking
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "12px", color: "#6b7280", fontWeight: 700, textAlign: "center" }}>
                    Animo beleggen
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "12px", color: "#6b7280", fontWeight: 700, textAlign: "center" }}>
                    Spaarrekening (1,5% p/j)
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", borderBottom: "1px solid #e5e7eb" }}>
                  <div style={{ padding: "12px", fontSize: "13px", color: "#374151", fontWeight: 600 }}>Verwacht eindresultaat</div>
                  <div style={{ padding: "10px 12px", fontSize: "clamp(20px,2vw,30px)", color: "#111827", fontWeight: 700, textAlign: "center", lineHeight: 1 }}>
                    {formatCurrency(finalBalance)}
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "clamp(20px,2vw,30px)", color: "#111827", fontWeight: 700, textAlign: "center", lineHeight: 1 }}>
                    {formatCurrency(freeWealthSavingsBalance)}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", borderBottom: "1px solid #e5e7eb" }}>
                  <div style={{ padding: "10px 12px", fontSize: "13px", color: "#374151", fontWeight: 600 }}>Rendement in €</div>
                  <div style={{ padding: "10px 12px", fontSize: "17px", color: "#0d2a28", fontWeight: 700, textAlign: "center" }}>
                    {formatCurrency(freeWealthReturnAmount)}
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "17px", color: "#111827", fontWeight: 700, textAlign: "center" }}>
                    {formatCurrency(freeWealthSavingsReturnAmount)}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr" }}>
                  <div style={{ padding: "10px 12px", fontSize: "13px", color: "#374151", fontWeight: 600 }}>
                    Rendement in % van eigen inleg
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "15px", color: "#0d2a28", fontWeight: 700, textAlign: "center" }}>
                    {freeWealthAnimoReturnPct.toFixed(1).replace(".", ",")}%
                  </div>
                  <div style={{ padding: "10px 12px", fontSize: "15px", color: "#111827", fontWeight: 700, textAlign: "center" }}>
                    {freeWealthSavingsReturnPct.toFixed(1).replace(".", ",")}%
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: "12px",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px",
                  textAlign: "center",
                  fontSize: "16px",
                  fontWeight: 700,
                  color: freeWealthExtraVsSavings >= 0 ? "#0d2a28" : "#991b1b"
                }}
              >
                Extra resultaat met Animo: {freeWealthExtraVsSavings >= 0 ? "+" : "-"}
                {formatCurrency(Math.abs(freeWealthExtraVsSavings))}
              </div>

              <div
                style={{
                  marginTop: "12px",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px",
                  fontSize: "13px",
                  color: "#4b5563",
                  lineHeight: 1.5
                }}
              >
                <div>
                  Dit vermogen biedt volledige flexibiliteit, ook wel vrij vermogen genoemd. Je kunt er altijd bij,
                  al is het uiteraard de bedoeling om voor de lange termijn te investeren, want dat geeft de beste
                  eindresultaten.
                </div>
                <div style={{ marginTop: "8px" }}>
                  Dit vermogen kan mooi dienen als inkomstenaanvulling bijvoorbeeld na de CFK-uitkering.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {isPensionInfoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pensioen Animo overzicht"
          onClick={() => setIsPensionInfoModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(13,42,40,0.45)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "760px",
              backgroundColor: "#ffffff",
              border: "1px solid #e1dccb",
              borderRadius: "12px",
              boxShadow: "0 12px 40px rgba(0,0,0,0.2)",
              padding: "20px"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "20px", fontWeight: 700, color: "#111827" }}>
                <span>Pensioen Animo</span>
                <span style={{ width: "14px", height: "3px", backgroundColor: "#6672a8", borderRadius: "2px" }} />
              </div>
              <button
                type="button"
                onClick={() => setIsPensionInfoModalOpen(false)}
                style={{
                  border: "1px solid #d1d5db",
                  backgroundColor: "#fff",
                  color: "#111827",
                  borderRadius: "8px",
                  width: "34px",
                  height: "34px",
                  lineHeight: "1",
                  fontSize: "20px",
                  cursor: "pointer"
                }}
              >
                ×
              </button>
            </div>
            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                backgroundColor: "#f9fafb",
                padding: "16px"
              }}
            >
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: "8px",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "10px 12px",
                  marginBottom: "12px"
                }}
              >
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  Looptijd calculator: {investmentHorizon2} jaar
                </div>
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  Portefeuille: {profile2}
                </div>
                <div style={{ fontSize: "13px", color: "#374151", textAlign: "center", fontWeight: 600 }}>
                  Start uitkering: {aowAge} jaar
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px",
                  marginBottom: "12px"
                }}
              >
                <div style={{ fontSize: "13px", color: "#6B7280", marginBottom: "8px" }}>
                  Verwacht eindresultaat pensioen
                </div>
                <div style={{ fontSize: "clamp(24px, 2.4vw, 36px)", fontWeight: 700, color: "#111827", lineHeight: 1 }}>
                  {formatCurrency(pensionExpectedEndResult)}
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px",
                  marginBottom: "12px"
                }}
              >
                <div style={{ fontSize: "13px", color: "#6B7280", marginBottom: "10px", fontWeight: 600 }}>
                  Inlegoverzicht
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: "8px", columnGap: "12px" }}>
                  <div style={{ fontSize: "14px", color: "#111827" }}>Totale inleg</div>
                  <div style={{ fontSize: "14px", color: "#111827", fontWeight: 700 }}>{formatCurrency(pensionGrossContributionTotal)}</div>

                  <div style={{ fontSize: "14px", color: "#111827" }}>Indicatieve belastingteruggave</div>
                  <div style={{ fontSize: "14px", color: "#0d2a28", fontWeight: 700 }}>
                    {formatCurrency(pensionTaxRefundOnOneTimeContributions)}
                  </div>

                  <div style={{ fontSize: "14px", color: "#111827", fontWeight: 700, paddingTop: "2px", borderTop: "1px solid #e5e7eb" }}>
                    Netto eigen inleg
                  </div>
                  <div style={{ fontSize: "14px", color: "#111827", fontWeight: 700, paddingTop: "2px", borderTop: "1px solid #e5e7eb" }}>
                    {formatCurrency(pensionNetOwnContributionTotal)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px"
                }}
              >
                <div style={{ fontSize: "13px", color: "#6B7280", marginBottom: "10px", fontWeight: 600 }}>
                  Rendementsoverzicht
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: "8px", columnGap: "12px" }}>
                  <div style={{ fontSize: "14px", color: "#111827" }}>Rendement op netto inleg</div>
                  <div style={{ fontSize: "14px", color: "#0d2a28", fontWeight: 700 }}>{formatCurrency(pensionReturnOnNetContribution)}</div>

                  <div style={{ fontSize: "14px", color: "#111827" }}>Rendement op netto inleg (%)</div>
                  <div style={{ fontSize: "14px", color: "#0d2a28", fontWeight: 700 }}>{formatPercentOneDecimal(pensionReturnOnNetContributionPct)}</div>

                  <div style={{ fontSize: "14px", color: "#111827" }}>
                    Indicatieve jaarlijkse uitkering vanaf AOW gedurende {lifeline.pensionPayoutYears} jaar
                  </div>
                  <div style={{ fontSize: "14px", color: "#111827", fontWeight: 700 }}>{formatCurrency(lifeline.pensionAnnualPayout)}</div>
                </div>
              </div>

              <div
                style={{
                  marginTop: "12px",
                  border: "1px solid #e5e7eb",
                  borderRadius: "8px",
                  backgroundColor: "#fff",
                  padding: "12px",
                  fontSize: "13px",
                  color: "#4b5563",
                  lineHeight: 1.5
                }}
              >
                <div>
                  Dit vermogen bouw je op als pensioen voorziening. Het is echt bedoeld voor je oude dag en biedt
                  mooie voordelen tijdens de opbouwfase, zoals:
                </div>
                <ul style={{ marginTop: "8px", paddingLeft: "18px" }}>
                  <li>De inleg krijg je deels terug van de belastingdienst.</li>
                  <li>Over dit vermogen wordt geen vermogensbelasting gerekend.</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default InvestmentCalculator;
