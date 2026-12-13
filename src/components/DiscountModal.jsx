import { useState } from "react";
import { Modal } from "./Modal";
import { brl, btnGhost, btnPrimary, fieldCls, fieldStyle, getColors, ghostStyle, useTheme } from "../lib";

/**
 * Define o desconto (em R$ ou em %) sobre um valor base: uma linha do carrinho ou a compra toda.
 * Chama onApply(centavos). Validação: maior que zero e no máximo o valor base.
 */
export function DiscountModal({ title, subtitle, base, onApply, onClose }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const [mode, setMode] = useState("brl");
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

  const raw = parseFloat(value.replace(",", "."));
  const cents = Number.isFinite(raw) ? (mode === "pct" ? Math.round((base * raw) / 100) : Math.round(raw * 100)) : 0;

  function submit(e) {
    e.preventDefault();
    if (!(cents > 0)) return setError("Informe um desconto maior que zero.");
    if (cents > base) return setError(`O desconto não pode ser maior que ${brl(base)}.`);
    onApply(cents);
  }

  const tab = (m, label) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      className="flex-1 rounded-lg py-2 text-sm font-semibold"
      style={mode === m ? { backgroundColor: "#2563eb", color: "#fff" } : { color: c.textSecondary }}
    >
      {label}
    </button>
  );

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-1 rounded-xl p-1" style={{ backgroundColor: c.card }}>
          {tab("brl", "Valor (R$)")}
          {tab("pct", "Percentual (%)")}
        </div>
        <input
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(""); }}
          placeholder={mode === "pct" ? "Ex.: 10" : "Ex.: 5,00"}
          className={fieldCls}
          style={fieldStyle(c)}
        />
        <p className="text-sm" style={{ color: c.textSecondary }}>
          Desconto: <strong style={{ color: c.text }}>{brl(cents)}</strong> · Valor base: {brl(base)}
        </p>
        {error && <p role="alert" className="text-sm font-medium text-red-500">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={btnGhost} style={ghostStyle(c)}>Cancelar</button>
          <button className={`${btnPrimary} flex-1`}>Aplicar desconto</button>
        </div>
      </form>
    </Modal>
  );
}
