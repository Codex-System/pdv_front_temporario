import { useState } from "react";
import { Modal } from "./Modal";
import { PAYMENT_LABELS, brl, btnGhost, btnPrimary, fieldCls, fieldStyle, getColors, ghostStyle, labelCls, useTheme } from "../lib";

const NOTES = [1000, 2000, 5000, 10000, 20000]; // atalhos de notas (centavos)
const HIGH_CHANGE = 10000; // avisa quando o troco passa de R$ 100,00 (ajuste conforme o comércio)
const toField = (cents) => (cents / 100).toFixed(2).replace(".", ",");
const toCents = (text) => {
  const n = parseFloat(text.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/**
 * Lança UM pagamento da venda. A compra pode ser dividida em vários pagamentos, de meios diferentes
 * ou repetidos (pix + pix, débito + débito, dinheiro + crédito...).
 * - amount: quanto da compra este meio paga (começa preenchido com o restante; nunca passa do restante)
 * - DINHEIRO: o operador também informa o valor recebido; troco = recebido - amount
 * Ao confirmar chama onConfirm({ amount, cashReceived }) (centavos; cashReceived é null fora do dinheiro).
 * O backend recalcula e valida tudo de novo em api.registerSale.
 */
export function PaymentModal({ method, remaining, onConfirm, onClose }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const [amountText, setAmountText] = useState(toField(remaining));
  const [receivedText, setReceivedText] = useState("");

  const isCash = method === "dinheiro";
  const amount = toCents(amountText);
  const received = toCents(receivedText);
  const change = received - amount;
  const amountOk = amount > 0 && amount <= remaining;
  const cashEnough = received >= amount && received > 0;
  const canConfirm = amountOk && (!isCash || cashEnough);

  function submit(e) {
    e.preventDefault();
    if (canConfirm) onConfirm({ amount, cashReceived: isCash ? received : null });
  }

  const chip = (label, onClick) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className="rounded-lg border-2 px-3 py-2 text-sm font-semibold transition hover:border-blue-500"
      style={{ backgroundColor: c.card, borderColor: c.border, color: c.text }}
    >
      {label}
    </button>
  );

  return (
    <Modal title={`Pagamento em ${PAYMENT_LABELS[method]}`} subtitle={`Restante da compra: ${brl(remaining)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className={labelCls} style={{ color: c.textSecondary }}>Valor a pagar neste meio (R$)</label>
          <input autoFocus onFocus={(e) => e.target.select()} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} className={`${fieldCls} text-xl`} style={fieldStyle(c)} />
          {amountText.trim() !== "" && !amountOk && (
            <p role="alert" className="mt-1 text-sm font-medium text-red-500">
              {amount > remaining ? `O valor não pode passar do restante (${brl(remaining)}).` : "Informe um valor maior que zero."}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {chip("Restante", () => setAmountText(toField(remaining)))}
          {chip("Metade", () => setAmountText(toField(Math.round(remaining / 2))))}
        </div>

        {isCash ? (
          <>
            <div>
              <label className={labelCls} style={{ color: c.textSecondary }}>Valor recebido (R$)</label>
              <input inputMode="decimal" value={receivedText} onChange={(e) => setReceivedText(e.target.value)} placeholder="0,00" className={`${fieldCls} text-xl`} style={fieldStyle(c)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {chip("Valor exato", () => setReceivedText(toField(amount)))}
              {NOTES.map((cents) => chip(brl(cents), () => setReceivedText(toField(cents))))}
            </div>
            {received > 0 && amountOk && (
              <div
                className="rounded-xl border-2 p-4 text-center"
                style={cashEnough ? { borderColor: "#22c55e", backgroundColor: "rgba(34,197,94,0.12)" } : { borderColor: "#ef4444", backgroundColor: "rgba(239,68,68,0.12)" }}
              >
                <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: c.textSecondary }}>
                  {cashEnough ? "Troco a devolver" : "Valor insuficiente. Faltam"}
                </p>
                <p className="text-4xl font-bold" style={{ color: c.text }}>{brl(cashEnough ? change : -change)}</p>
              </div>
            )}
            {cashEnough && amountOk && change >= HIGH_CHANGE && (
              <p role="alert" className="text-sm font-medium text-amber-500">Troco alto. Confira o valor recebido antes de confirmar.</p>
            )}
          </>
        ) : (
          <p className="text-sm" style={{ color: c.textSecondary }}>Confirme somente depois que o pagamento for aprovado.</p>
        )}

        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={btnGhost} style={ghostStyle(c)}>Cancelar</button>
          <button disabled={!canConfirm} className={`${btnPrimary} flex-1`}>
            {amount === remaining ? "Confirmar pagamento" : "Adicionar pagamento"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
