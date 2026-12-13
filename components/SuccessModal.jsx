import { CheckCircle } from "lucide-react";
import { Modal } from "./Modal";
import { PAYMENT_LABELS, brl, btnPrimary, getColors, useTheme } from "../lib";

/** Resumo da venda concluída. sale = { saleId, subtotal, discounts, total, payments: [{ method, amount, cashReceived, change }] } */
export function SuccessModal({ sale, onClose }) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const change = sale.payments.reduce((s, p) => s + (p.change ?? 0), 0);
  const row = (label, value, extra = "") => (
    <div className="flex items-center justify-between py-1.5">
      <span style={{ color: c.textSecondary }}>{label}</span>
      <span className={`font-medium ${extra}`}>{value}</span>
    </div>
  );

  return (
    <Modal title="Venda finalizada" subtitle={`Venda nº ${sale.saleId}`} onClose={onClose}>
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-green-600/20">
        <CheckCircle className="h-10 w-10 text-green-500" />
      </div>
      <div className="mb-5 rounded-xl p-4" style={{ backgroundColor: c.card, border: `1px solid ${c.border}` }}>
        {row("Subtotal", brl(sale.subtotal))}
        {sale.discounts > 0 && row("Descontos", `- ${brl(sale.discounts)}`, "text-red-500")}
        <div className="my-1 border-t pt-1" style={{ borderColor: c.border }}>
          {row("Total", brl(sale.total), "text-2xl font-bold text-green-500")}
        </div>
        {sale.payments.length > 0 && (
          <div className="border-t pt-2" style={{ borderColor: c.border }}>
            <p className="pb-1 text-xs font-semibold uppercase tracking-wide" style={{ color: c.textSecondary }}>Pagamentos</p>
            {sale.payments.map((p, i) => <div key={i}>{row(PAYMENT_LABELS[p.method], brl(p.amount))}</div>)}
          </div>
        )}
      </div>
      {change > 0 && (
        <div className="mb-5 rounded-xl border-2 border-amber-500 bg-amber-500/10 p-4 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-amber-600">Troco a devolver</p>
          <p className="text-4xl font-bold">{brl(change)}</p>
        </div>
      )}
      <button autoFocus onClick={onClose} className={`${btnPrimary} w-full`}>Nova venda</button>
    </Modal>
  );
}
