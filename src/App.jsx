import { useContext, useEffect, useRef, useState } from "react";
import { Barcode, Trash2 } from "lucide-react";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { CartPanel } from "./components/CartPanel";
import { SuccessModal } from "./components/SuccessModal";
import { Modal } from "./components/Modal";
import { AdminAuthModal } from "./components/AdminAuthModal";
import { DiscountModal } from "./components/DiscountModal";
import { PaymentModal } from "./components/PaymentModal";
import { LoginScreen } from "./components/LoginScreen";
import { closeShift, getCurrentShift, registerCancellation, registerSale, searchProducts } from "./api";
import { goToPortal, startSession } from "./platform";
import {
  PAYMENT_LABELS, ThemeContext, brl, clearDraft, loadDraft, saveDraft, btnGhost, btnPrimary, fieldCls, fieldStyle, getColors, ghostStyle, lineTotal, uid,
} from "./lib";

// Textos do modal de senha admin, por ação (a mesma chave é enviada ao backend em api.authorizeAdmin).
const AUTH_TEXT = {
  "item-discount": ["Desconto no item", "Autorização do administrador para dar desconto neste item."],
  "sale-discount": ["Desconto na compra", "Autorização do administrador para dar desconto no total da compra."],
  "cancel-item": ["Cancelar item", "Autorização do administrador para remover este item."],
  "cancel-sale": ["Cancelar venda", "Autorização do administrador para cancelar toda a venda."],
  "close-shift": ["Fechar caixa", "Autorização do administrador para fechar o caixa e encerrar o turno."],
  "cancel-payment": ["Remover pagamento", "Autorização do administrador para remover um pagamento já lançado."],
};
const LOCK_MSG = "Há pagamentos lançados. Remova-os (senha admin) para alterar a venda.";
const GRID = "grid grid-cols-[50px_140px_100px_1fr_80px_110px_110px_120px_50px] gap-3";

export default function App() {
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [session, setSession] = useState(null); // turno aberto (api.openShift)
  const [activeTab, setActiveTab] = useState("vendas");
  const [cart, setCart] = useState([]); // { ...produto, lineId, quantity, discount (centavos da linha), discountAuthId }
  const [saleDisc, setSaleDisc] = useState(null); // { value (centavos), authId } | null
  const [modal, setModal] = useState(null); // um modal por vez: products | quantity | auth | discount | success
  const [lastSale, setLastSale] = useState(null);
  const [search, setSearch] = useState("");
  const [searchMsg, setSearchMsg] = useState("");
  const [saleError, setSaleError] = useState("");
  const [finalizing, setFinalizing] = useState(false);
  const [payments, setPayments] = useState([]); // { id, method, amount, cashReceived, change } (centavos); a compra pode ser dividida
  const searchRef = useRef(null);
  const [boot, setBoot] = useState(false); // fica false até validar o login único e procurar turno aberto
  const [draftId, setDraftId] = useState(uid); // id do rascunho = clientSaleId (idempotência, sobrevive a recarregar)
  const c = getColors(isDarkMode);

  // O campo de busca (e o leitor de código de barras) volta a ter foco quando nenhum modal está aberto.
  useEffect(() => {
    if (session && !modal) searchRef.current?.focus();
  }, [session, modal]);

  // Ao abrir (ou recarregar o PWA): valida o login único e retoma o turno e a venda em andamento.
  useEffect(() => {
    let alive = true;
    (async () => {
      const platform = await startSession();
      if (!platform) return goToPortal();
      const shift = await getCurrentShift().catch(() => null);
      if (!alive) return;
      if (shift) {
        const draft = loadDraft(shift.id);
        setSession(shift);
        if (draft) {
          setCart(draft.cart);
          setSaleDisc(draft.saleDisc);
          setPayments(draft.payments);
          setDraftId(draft.id);
        }
      }
      setBoot(true);
    })();
    return () => { alive = false; };
  }, []);

  // Guarda a venda em andamento neste dispositivo: recarregar a página não perde carrinho nem pagamentos.
  useEffect(() => {
    if (session) saveDraft(session.id, { id: draftId, cart, saleDisc, payments });
  }, [session, draftId, cart, saleDisc, payments]);

  // ---------- Totais (centavos) ----------
  const subtotal = cart.reduce((s, i) => s + Math.round(i.price * i.quantity), 0);
  const itemDiscounts = cart.reduce((s, i) => s + i.discount, 0);
  const saleDiscount = saleDisc?.value ?? 0;
  const total = subtotal - itemDiscounts - saleDiscount;
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  const remaining = total - paid; // quanto ainda falta pagar
  const changeTotal = payments.reduce((sum, p) => sum + (p.change ?? 0), 0);
  const locked = payments.length > 0; // com pagamentos lançados o total não pode mudar

  const closeModal = () => setModal(null);
  const clearCart = () => { setCart([]); setSaleDisc(null); setPayments([]); setDraftId(uid()); };

  // ---------- Carrinho ----------
  // Mesmo produto soma na mesma linha. Mudou o carrinho => o desconto da compra é desfeito
  // (o administrador autorizou um valor para AQUELE carrinho).
  function addToCart(product, quantity = 1) {
    setCart((prev) =>
      prev.some((i) => i.id === product.id)
        ? prev.map((i) => (i.id === product.id ? { ...i, quantity: +(i.quantity + quantity).toFixed(3) } : i))
        : [...prev, { ...product, lineId: uid(), quantity, discount: 0, discountAuthId: null }]
    );
    setSaleDisc(null);
  }

  function removeItem(lineId) {
    setCart((prev) => prev.filter((i) => i.lineId !== lineId));
    setSaleDisc(null);
  }

  // ---------- Busca ----------
  // Código de barras / código interno exato, ou resultado único, entra direto no carrinho.
  async function runSearch(e) {
    e.preventDefault();
    const q = search.trim();
    if (!q) return;
    if (locked) return setSearchMsg(LOCK_MSG);
    setSearchMsg("");
    let results;
    try {
      results = await searchProducts(q);
    } catch {
      return setSearchMsg("Não foi possível buscar produtos. Tente novamente.");
    }
    const exact = results.find((p) => p.ean === q || p.internalCode.toLowerCase() === q.toLowerCase());
    if (results.length === 0) setSearchMsg("Nenhum produto encontrado.");
    else if (exact || results.length === 1) { addToCart(exact ?? results[0]); setSearch(""); }
    else setModal({ type: "products", results });
  }

  // ---------- Autorização admin (descontos e cancelamentos) ----------
  async function handleAuthorized(auth) {
    const m = modal;
    if (m.action === "item-discount") return setModal({ type: "discount", target: "item", item: m.item, authId: auth.authId });
    if (m.action === "sale-discount") return setModal({ type: "discount", target: "sale", authId: auth.authId });
    // Fechar o caixa: se o backend recusar, o erro aparece no modal e o caixa continua aberto.
    if (m.action === "close-shift") {
      await closeShift({ authId: auth.authId });
      clearCart();
      clearDraft(session.id);
      setModal(null);
      setSession(null);
      return;
    }
    // Cancelamentos: a trilha de auditoria precisa ser gravada ANTES de remover (se falhar, o erro aparece no modal).
    if (m.action === "cancel-payment") {
      await registerCancellation({ type: "payment", authId: auth.authId, payments: [{ method: m.payment.method, amount: m.payment.amount }] });
      setPayments((prev) => prev.filter((x) => x.id !== m.payment.id));
      return closeModal();
    }
    const isItem = m.action === "cancel-item";
    await registerCancellation({
      type: isItem ? "item" : "sale",
      authId: auth.authId,
      items: (isItem ? [m.item] : cart).map((i) => ({ productId: i.id, quantity: i.quantity, unitPrice: i.price })),
      ...(isItem ? {} : { payments: payments.map(({ method, amount }) => ({ method, amount })) }),
    });
    if (isItem) removeItem(m.item.lineId); else clearCart();
    closeModal();
  }

  function applyDiscount(cents) {
    if (modal.target === "item") {
      setCart((prev) => prev.map((i) => (i.lineId === modal.item.lineId ? { ...i, discount: cents, discountAuthId: modal.authId } : i)));
    } else {
      setSaleDisc({ value: cents, authId: modal.authId });
    }
    closeModal();
  }

  // ---------- Finalizar venda ----------
  // Lança um pagamento (vindo do PaymentModal). O mesmo meio pode repetir (pix + pix, débito + débito...).
  function addPayment({ amount, cashReceived }) {
    if (!(amount > 0) || amount > remaining) return;
    const method = modal.method;
    setPayments((prev) => [
      ...prev,
      { id: uid(), method, amount, cashReceived, change: cashReceived === null ? null : cashReceived - amount },
    ]);
    closeModal();
  }

  // A soma dos pagamentos precisa fechar o total (restante = 0); o backend revalida tudo.
  async function finalizeSale() {
    if (!cart.length || finalizing || remaining !== 0) return false;
    if (!payments.length && total !== 0) return false;
    setFinalizing(true);
    setSaleError("");
    const sale = {
      clientSaleId: draftId,
      payments: payments.map(({ method, amount, cashReceived, change }) => ({ method, amount, cashReceived, change })),
      items: cart.map((i) => ({
        productId: i.id, quantity: i.quantity, unitPrice: i.price,
        discount: i.discount, discountAuthId: i.discountAuthId, lineTotal: lineTotal(i),
      })),
      subtotal, itemDiscounts, saleDiscount, saleDiscountAuthId: saleDisc?.authId ?? null, total,
    };
    try {
      const { saleId } = await registerSale(sale);
      setLastSale({ saleId, subtotal, discounts: itemDiscounts + saleDiscount, total, payments: sale.payments });
      clearCart();
      setModal({ type: "success" });
      return true;
    } catch (ex) {
      setSaleError(ex.message || "Não foi possível registrar a venda. Tente novamente.");
      return false;
    } finally {
      setFinalizing(false);
    }
  }

  // Fechar o caixa: bloqueado enquanto houver venda ativa (finalizar ou cancelar antes)
  // e só acontece com a autorização do administrador.
  function requestCloseShift() {
    if (cart.length > 0) return setModal({ type: "open-sale" });
    setModal({ type: "auth", action: "close-shift" });
  }

  const themeValue = { isDarkMode, toggleTheme: () => setIsDarkMode((d) => !d) };

  if (!boot) {
    return <div className="flex h-screen items-center justify-center bg-slate-950 text-slate-300">Conectando...</div>;
  }

  if (!session) {
    return (
      <ThemeContext.Provider value={themeValue}>
        <LoginScreen onOpen={setSession} />
      </ThemeContext.Provider>
    );
  }

  const [authTitle, authText] = modal?.type === "auth" ? AUTH_TEXT[modal.action] : [];

  return (
    <ThemeContext.Provider value={themeValue}>
      <div className="flex h-screen flex-col overflow-hidden" style={{ backgroundColor: c.bg }}>
        <Header operator={session.operator} onLogout={requestCloseShift} />

        <div className="flex flex-1 overflow-hidden">
          <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />

          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="p-4" style={{ borderBottom: `1px solid ${c.border}` }}>
              <form onSubmit={runSearch}>
                <div className="relative">
                  <Barcode className="absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-blue-400" />
                  <input
                    ref={searchRef}
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setSearchMsg(""); }}
                    placeholder="Pesquisar por nome, código ou ler o código de barras..."
                    className="w-full rounded-xl border-2 py-4 pl-14 pr-28 text-lg outline-none focus:border-blue-600"
                    style={{ backgroundColor: c.surface, borderColor: c.border, color: c.text }}
                  />
                  <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-blue-600 px-6 py-2.5 font-semibold text-white hover:bg-blue-700">Buscar</button>
                </div>
              </form>
              {searchMsg && <p role="alert" className="mt-2 text-sm font-medium text-red-500">{searchMsg}</p>}
            </div>

            <div className="flex-1 overflow-hidden p-4">
              {cart.length === 0 ? (
                <div className="flex h-full items-center justify-center" style={{ color: c.textSecondary }}>
                  <div className="text-center">
                    <Barcode className="mx-auto mb-4 h-20 w-20 opacity-30" />
                    <p className="text-xl">Nenhum produto adicionado</p>
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col overflow-auto rounded-xl border" style={{ backgroundColor: c.surface, borderColor: c.border }}>
                  <div className="min-w-250">
                    <div className={`${GRID} px-4 py-3 text-sm font-semibold text-white`} style={{ backgroundColor: c.accent }}>
                      <div>Item</div><div>EAN</div><div>Código</div><div>Descrição</div>
                      <div className="text-center">Qtd</div><div className="text-right">Unit.</div>
                      <div className="text-right">Desc.</div><div className="text-right">Total</div><div />
                    </div>
                    <ul>
                      {cart.map((item, idx) => (
                        <li
                          key={item.lineId}
                          onClick={() => (locked ? setSearchMsg(LOCK_MSG) : setModal({ type: "auth", action: "item-discount", item }))}
                          title="Clique para dar desconto neste item"
                          className={`group ${GRID} cursor-pointer items-center px-4 py-3 transition hover:bg-blue-600/10`}
                          style={{ borderBottom: `1px solid ${c.border}`, color: c.text }}
                        >
                          <div className="font-mono text-blue-500">{idx + 1}</div>
                          <div className="font-mono text-sm">{item.ean}</div>
                          <div className="font-mono text-sm">{item.internalCode}</div>
                          <div className="text-sm">{item.name}</div>
                          <div className="text-center font-mono font-semibold">{item.quantity}</div>
                          <div className="text-right font-mono">{brl(item.price)}</div>
                          <div className="text-right font-mono text-red-500">{item.discount > 0 ? `- ${brl(item.discount)}` : brl(0)}</div>
                          <div className="text-right font-mono font-semibold text-blue-500">{brl(lineTotal(item))}</div>
                          <div className="flex justify-center">
                            <button
                              aria-label={`Cancelar ${item.name}`}
                              onClick={(e) => { e.stopPropagation(); if (locked) return setSearchMsg(LOCK_MSG); setModal({ type: "auth", action: "cancel-item", item }); }}
                              className="rounded-lg p-2 opacity-60 transition hover:bg-red-600/20 hover:opacity-100"
                            >
                              <Trash2 className="h-5 w-5 text-red-500" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </div>

          <CartPanel
            subtotal={subtotal}
            itemDiscounts={itemDiscounts}
            saleDiscount={saleDiscount}
            payments={payments}
            remaining={remaining}
            changeTotal={changeTotal}
            hasItems={cart.length > 0}
            saleError={saleError}
            finalizing={finalizing}
            onAddPayment={(method) => { setSaleError(""); setModal({ type: "payment", method }); }}
            onRemovePayment={(payment) => setModal({ type: "auth", action: "cancel-payment", payment })}
            onFinalizeSale={finalizeSale}
            onOpenSaleDiscount={() => setModal({ type: "auth", action: "sale-discount" })}
            onRemoveSaleDiscount={() => setSaleDisc(null)}
            onOpenCancelSale={() => setModal({ type: "auth", action: "cancel-sale" })}
          />
        </div>

        {modal?.type === "products" && (
          <ProductListModal results={modal.results} onPick={(product) => setModal({ type: "quantity", product })} onClose={closeModal} />
        )}
        {modal?.type === "quantity" && (
          <QuantityModal
            product={modal.product}
            onConfirm={(n) => { addToCart(modal.product, n); setSearch(""); closeModal(); }}
            onClose={closeModal}
          />
        )}
        {modal?.type === "auth" && (
          <AdminAuthModal
            title={authTitle}
            subtitle={
              modal.item ? `${authText} Item: ${modal.item.name}.`
              : modal.payment ? `${authText} ${PAYMENT_LABELS[modal.payment.method]}: ${brl(modal.payment.amount)}.`
              : authText
            }
            action={modal.action}
            context={
              modal.item ? { lineId: modal.item.lineId, productId: modal.item.id }
              : modal.payment ? { paymentId: modal.payment.id, method: modal.payment.method, amount: modal.payment.amount }
              : {}
            }
            onAuthorized={handleAuthorized}
            onClose={closeModal}
          />
        )}
        {modal?.type === "discount" && (
          <DiscountModal
            title={modal.target === "item" ? "Desconto no item" : "Desconto na compra"}
            subtitle={modal.target === "item" ? modal.item.name : "O desconto é aplicado sobre o total da compra."}
            base={modal.target === "item" ? Math.round(modal.item.price * modal.item.quantity) : subtotal - itemDiscounts}
            onApply={applyDiscount}
            onClose={closeModal}
          />
        )}
        {modal?.type === "payment" && (
          <PaymentModal method={modal.method} remaining={remaining} onConfirm={addPayment} onClose={closeModal} />
        )}
        {modal?.type === "open-sale" && (
          <Modal title="Há uma venda em andamento" subtitle="Para fechar o caixa, finalize ou cancele a venda atual." onClose={closeModal}>
            <button autoFocus onClick={closeModal} className={`${btnPrimary} w-full`}>Entendi</button>
          </Modal>
        )}
        {modal?.type === "success" && lastSale && <SuccessModal sale={lastSale} onClose={closeModal} />}
      </div>
    </ThemeContext.Provider>
  );
}

// ---------- Modais locais ----------

function ProductListModal({ results, onPick, onClose }) {
  const c = getColors(useThemeDark());
  return (
    <Modal title="Selecione o produto" subtitle={`${results.length} produto(s) encontrado(s)`} onClose={onClose} width="max-w-3xl">
      <ul className="space-y-2">
        {results.map((p) => (
          <li key={p.id}>
            <button
              autoFocus={p === results[0]}
              onClick={() => onPick(p)}
              className="grid w-full grid-cols-[1fr_auto] items-center gap-4 rounded-xl border-2 p-4 text-left transition hover:border-blue-500 sm:grid-cols-[140px_90px_1fr_110px]"
              style={{ backgroundColor: c.card, borderColor: c.border, color: c.text }}
            >
              <span className="hidden font-mono text-sm sm:block">{p.ean}</span>
              <span className="hidden font-mono text-sm text-blue-500 sm:block">{p.internalCode}</span>
              <span>{p.name}</span>
              <span className="text-right text-lg font-semibold text-green-500">{brl(p.price)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function QuantityModal({ product, onConfirm, onClose }) {
  const c = getColors(useThemeDark());
  const [value, setValue] = useState("1");
  const [error, setError] = useState("");

  function submit(e) {
    e.preventDefault();
    const n = parseFloat(value.replace(",", "."));
    if (!(n > 0)) return setError("Informe uma quantidade maior que zero.");
    onConfirm(+n.toFixed(3));
  }

  return (
    <Modal title="Quantidade" subtitle={`${product.name} · ${brl(product.price)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <input
          autoFocus
          inputMode="decimal"
          value={value}
          onFocus={(e) => e.target.select()}
          onChange={(e) => { setValue(e.target.value); setError(""); }}
          className={fieldCls}
          style={fieldStyle(c)}
        />
        {error && <p role="alert" className="text-sm font-medium text-red-500">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className={btnGhost} style={ghostStyle(c)}>Cancelar</button>
          <button className={`${btnPrimary} flex-1`}>Adicionar</button>
        </div>
      </form>
    </Modal>
  );
}

function useThemeDark() {
  return useContext(ThemeContext).isDarkMode;
}
