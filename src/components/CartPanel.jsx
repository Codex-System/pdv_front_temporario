import { Banknote, CreditCard, Percent, Smartphone, Wallet, XCircle } from "lucide-react";
import { PAYMENT_LABELS, brl, getColors, useTheme } from "../lib";

// Meios de pagamento (ids enviados ao backend). Cartão separado em Crédito e Débito.
const METHODS = [
  { id: "dinheiro", icon: Banknote, label: "Dinheiro", tint: "text-green-500" },
  { id: "credito", icon: CreditCard, label: "Crédito", tint: "text-purple-500" },
  { id: "debito", icon: Wallet, label: "Débito", tint: "text-indigo-500" },
  { id: "pix", icon: Smartphone, label: "PIX", tint: "text-teal-500" },
];

/**
 * Painel de resumo e pagamento. A compra pode ser paga em partes (vários meios, inclusive repetidos).
 * - clicar em um meio chama onAddPayment(id) (o App abre o PaymentModal)
 * - payments = [{ id, method, amount, cashReceived, change }] já lançados; remover pede senha admin (onRemovePayment)
 * - Finalizar só habilita com restante = 0. Com pagamentos lançados, descontos ficam travados (o total não pode mudar).
 */
export function CartPanel({
  subtotal, itemDiscounts, saleDiscount, payments, remaining, changeTotal, hasItems, saleError, finalizing,
  onAddPayment, onRemovePayment, onFinalizeSale, onOpenSaleDiscount, onRemoveSaleDiscount, onOpenCancelSale,
}) {
  const { isDarkMode } = useTheme();
  const c = getColors(isDarkMode);
  const total = subtotal - itemDiscounts - saleDiscount;
  const locked = payments.length > 0;
  const canPay = hasItems && remaining > 0 && !finalizing;
  const canFinalize = hasItems && !finalizing && remaining === 0 && (locked || total === 0);

  const line = (label, value, cls = "") => (
    <div className="flex justify-between" style={{ color: c.textSecondary }}>
      <span>{label}</span>
      <span className={`font-mono ${cls}`}>{value}</span>
    </div>
  );

  return (
    <div className="flex w-96 flex-col space-y-5 overflow-y-auto p-6" style={{ backgroundColor: c.panel, borderLeft: `1px solid ${c.border}` }}>
      <h2 className="text-xl font-semibold" style={{ color: c.text }}>Resumo da venda</h2>

      <div className="space-y-3 rounded-xl border p-4" style={{ backgroundColor: c.card, borderColor: c.border }}>
        {line("Subtotal", brl(subtotal))}
        {line("Descontos (itens)", `- ${brl(itemDiscounts)}`, "text-red-500")}
        {saleDiscount > 0 && (
          <div className="flex items-center justify-between" style={{ color: c.textSecondary }}>
            <span>
              Desconto na compra{" "}
              {!locked && <button onClick={onRemoveSaleDiscount} className="text-xs text-blue-500 underline">remover</button>}
            </span>
            <span className="font-mono text-red-500">- {brl(saleDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-3 text-2xl font-bold" style={{ borderColor: c.border, color: isDarkMode ? "#60a5fa" : "#2563eb" }}>
          <span>TOTAL</span>
          <span className="font-mono">{brl(total)}</span>
        </div>
      </div>

      <div className="flex gap-2">
        <button
          onClick={onOpenSaleDiscount}
          disabled={!hasItems || locked}
          title={locked ? "Remova os pagamentos lançados para dar desconto" : undefined}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 py-3 font-semibold transition hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: c.card, borderColor: c.border, color: c.text }}
        >
          <Percent className="h-5 w-5" /> Desconto na compra
        </button>
        <button
          onClick={onOpenCancelSale}
          disabled={!hasItems}
          title="Cancelar venda"
          aria-label="Cancelar venda"
          className="rounded-xl border-2 px-4 py-3 transition hover:bg-red-600/20 disabled:cursor-not-allowed disabled:opacity-30"
          style={{ borderColor: c.border, backgroundColor: c.card }}
        >
          <XCircle className="h-5 w-5 text-red-500" />
        </button>
      </div>

      <div className="space-y-2">
        <span className="text-sm font-semibold" style={{ color: c.textSecondary }}>Forma de pagamento</span>
        <div className="grid grid-cols-4 gap-2">
          {METHODS.map(({ id, icon: Icon, label, tint }) => (
            <button
              key={id}
              onClick={() => onAddPayment(id)}
              disabled={!canPay}
              className="rounded-lg border-2 p-2 transition enabled:hover:scale-105 enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              style={{ backgroundColor: c.card, borderColor: c.border, color: c.text }}
            >
              <Icon className={`mx-auto mb-1 h-5 w-5 ${tint}`} />
              <span className="text-xs font-medium">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {locked && (
        <ul className="max-h-44 space-y-2 overflow-y-auto">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm" style={{ backgroundColor: c.card, borderColor: c.border }}>
              <div>
                <p className="font-medium" style={{ color: c.text }}>{PAYMENT_LABELS[p.method]}</p>
                {p.change > 0 && <p className="text-xs text-amber-600">Recebido {brl(p.cashReceived)} · troco {brl(p.change)}</p>}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold" style={{ color: c.text }}>{brl(p.amount)}</span>
                <button onClick={() => onRemovePayment(p)} aria-label={`Remover pagamento em ${PAYMENT_LABELS[p.method]}`} className="rounded p-1 transition hover:bg-red-600/20">
                  <XCircle className="h-5 w-5 text-red-500" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hasItems && (
        <div className="flex justify-between text-lg font-semibold" style={{ color: c.text }}>
          <span>Restante</span>
          <span className={`font-mono ${remaining > 0 ? "text-amber-500" : "text-green-500"}`}>{brl(remaining)}</span>
        </div>
      )}

      {changeTotal > 0 && (
        <div className="rounded-xl border-2 border-amber-500 bg-amber-500/10 p-3 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-amber-600">Troco a devolver</p>
          <p className="text-3xl font-bold" style={{ color: c.text }}>{brl(changeTotal)}</p>
        </div>
      )}

      {saleError && <p role="alert" className="text-sm font-medium text-red-500">{saleError}</p>}
      <button
        onClick={onFinalizeSale}
        disabled={!canFinalize}
        className={`w-full rounded-xl py-4 text-lg font-semibold transition ${canFinalize ? "bg-blue-600 text-white shadow-lg shadow-blue-600/40 hover:bg-blue-700" : "cursor-not-allowed bg-gray-700 text-gray-400"}`}
      >
        {finalizing ? "Registrando..." : "Finalizar venda"}
      </button>
    </div>
  );
}
