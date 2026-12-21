import React, { useState } from "react";
import { isConfiguredIncome, TAX_SYSTEM_LABELS } from "./additionalIncome.js";
import "./AdditionalIncomePanel.css";

export default function AdditionalIncomePanel({ sources, onChange, athleteStartAge, NumberInput }) {
  const [expanded, setExpanded] = useState(false);
  const configuredCount = sources.filter(isConfiguredIncome).length;
  const updateSource = (id, patch) => onChange(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));
  const addSource = () => onChange(rows => [...rows, {
    id: crypto.randomUUID(), name: "", monthlyAmount: 0, taxBasis: "gross", taxSystem: "box3", fromAge: athleteStartAge, toAge: ""
  }]);

  return (
    <div className="additional-income-panel">
      <button type="button" className="additional-income-toggle" aria-expanded={expanded}
        aria-controls="additional-income-content" onClick={() => setExpanded(value => !value)}>
        <span aria-hidden="true" className={expanded ? "additional-income-chevron expanded" : "additional-income-chevron"}>›</span>
        <span>Aanvullende inkomsten</span>
        {configuredCount > 0 && <span className="additional-income-count">{configuredCount} {configuredCount === 1 ? "inkomstenbron ingesteld" : "inkomstenbronnen ingesteld"}</span>}
      </button>
      <div id="additional-income-content" hidden={!expanded}>
        <p className="additional-income-hint">Inkomsten buiten Animo, op basis van de leeftijd van de sporter. Inklappen verandert de berekening niet.</p>
        <div className="additional-income-columns" aria-hidden="true">
          <span>Inkomstenbron</span><span>Bedrag p/m</span><span>Bruto / netto</span><span>Belastingstelsel</span><span>Leeftijd vanaf</span><span>Leeftijd t/m</span><span />
        </div>
        {sources.map((source, index) => {
          const invalidRange = source.toAge !== "" && source.toAge < source.fromAge;
          const errorId = `additional-income-error-${source.id}`;
          return (
            <div className="additional-income-source" key={source.id}>
              <div className="additional-income-row">
                <label><span className="additional-income-mobile-label">Inkomstenbron</span>
                  <input aria-label={`Inkomstenbron ${index + 1} naam`} maxLength={60} placeholder="Bijv. verhuur vastgoed"
                    value={source.name} onChange={event => updateSource(source.id, { name: event.target.value })} />
                </label>
                <label><span className="additional-income-mobile-label">Bedrag p/m</span>
                  <span className="additional-income-money"><span aria-hidden="true">€</span>
                    <NumberInput aria-label={`Inkomstenbron ${index + 1} bedrag per maand`} money max={5000000}
                      value={source.monthlyAmount} onChange={monthlyAmount => updateSource(source.id, { monthlyAmount })} />
                  </span>
                </label>
                <label><span className="additional-income-mobile-label">Bruto / netto</span>
                  <select aria-label={`Inkomstenbron ${index + 1} bruto of netto`} value={source.taxBasis}
                    onChange={event => updateSource(source.id, { taxBasis: event.target.value })}>
                    <option value="gross">Bruto</option><option value="net">Netto</option>
                  </select>
                </label>
                <label><span className="additional-income-mobile-label">Belastingstelsel</span>
                  <select aria-label={`Inkomstenbron ${index + 1} belastingstelsel`} value={source.taxSystem ?? "box3"}
                    onChange={event => updateSource(source.id, { taxSystem: event.target.value })}>
                    {Object.entries(TAX_SYSTEM_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label><span className="additional-income-mobile-label">Leeftijd vanaf</span>
                  <NumberInput aria-label={`Inkomstenbron ${index + 1} leeftijd vanaf`} min={0} max={120}
                    value={source.fromAge} onChange={fromAge => updateSource(source.id, { fromAge })} />
                </label>
                <label><span className="additional-income-mobile-label">Leeftijd t/m</span>
                  <input type="text" inputMode="numeric" placeholder="Doorlopend" aria-label={`Inkomstenbron ${index + 1} leeftijd tot en met (optioneel)`}
                    aria-invalid={invalidRange} aria-describedby={invalidRange ? errorId : undefined} value={source.toAge}
                    onChange={event => {
                      const raw = event.target.value;
                      if (/^\d{0,3}$/.test(raw)) updateSource(source.id, { toAge: raw === "" ? "" : Math.min(120, Number(raw)) });
                    }} />
                </label>
                <button type="button" className="additional-income-remove" aria-label={`Verwijder inkomstenbron ${index + 1}`}
                  onClick={() => onChange(rows => rows.filter(row => row.id !== source.id))}>×</button>
              </div>
              {invalidRange && <p id={errorId} className="additional-income-error" role="alert">De eindleeftijd moet gelijk aan of hoger dan de startleeftijd zijn. Deze regel telt nog niet mee.</p>}
            </div>
          );
        })}
        <button type="button" className="additional-income-add" onClick={addSource}>+ Inkomstenbron toevoegen</button>
        <p className="additional-income-hint additional-income-footnote">Maandbedrag × 12 per leeftijdsjaar, inclusief de eindleeftijd. Zonder eindleeftijd loopt de bron door binnen de getoonde periode. Bruto en netto worden getoond zoals ingevoerd, zonder belastingberekening of indexatie.</p>
      </div>
    </div>
  );
}
