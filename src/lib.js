// Utilitários compartilhados: tema, dinheiro e estilos dos modais.
// Antes o useTheme ficava dentro do App.jsx e os componentes importavam do App (import circular).
import { createContext, useContext } from "react";

export const ThemeContext = createContext({ isDarkMode: true, toggleTheme: () => {} });
export const useTheme = () => useContext(ThemeContext);

// Paleta única (antes havia 4 cópias de themeColors espalhadas pelos arquivos).
export const getColors = (dark) => ({
  bg: dark ? "#020617" : "#f8fafc",
  panel: dark ? "#0F172A" : "#ffffff",
  surface: dark ? "#0F172A" : "#ffffff",
  card: dark ? "#1E293B" : "#f1f5f9",
  border: dark ? "#334155" : "#cbd5e1",
  text: dark ? "#f1f5f9" : "#0f172a",
  textSecondary: dark ? "#94a3b8" : "#475569",
  accent: dark ? "#1E3A8A" : "#3b82f6",
});

// DINHEIRO: todos os valores do PDV são CENTAVOS (inteiros). Evita erros de ponto flutuante.
export const brl = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Total de uma linha do carrinho em centavos (preço x quantidade - desconto do item).
export const lineTotal = (item) => Math.round(item.price * item.quantity) - item.discount;

export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export const PAYMENT_LABELS = {
  dinheiro: "Dinheiro",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
  pix: "PIX",
};

// Estilos padrão dos campos e botões dos modais (tamanho e cor consistentes).
export const fieldCls = "w-full rounded-lg border-2 px-4 py-3 text-base outline-none focus:border-blue-500";
export const fieldStyle = (c) => ({ backgroundColor: c.card, borderColor: c.border, color: c.text });
export const labelCls = "mb-1.5 block text-sm font-medium";
export const btnPrimary = "rounded-xl bg-blue-600 px-4 py-3 text-base font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60";
export const btnDanger = "rounded-xl bg-red-600 px-4 py-3 text-base font-semibold text-white transition hover:bg-red-700 disabled:opacity-60";
export const btnGhost = "rounded-xl border-2 px-4 py-3 text-base font-semibold transition hover:opacity-80";
export const ghostStyle = (c) => ({ borderColor: c.border, color: c.text });

// Rascunho da venda em andamento (carrinho, desconto e pagamentos), por turno. Sobrevive a recarregar a página e a
// reiniciar o PWA. Fica só neste dispositivo (sem senhas nem dados de cartão). O id do rascunho é o clientSaleId.
const draftKey = (shiftId) => `pdv-draft:${shiftId}`;
export function loadDraft(shiftId) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(shiftId)));
  } catch {
    return null;
  }
}
export function saveDraft(shiftId, draft) {
  try {
    localStorage.setItem(draftKey(shiftId), JSON.stringify(draft));
  } catch {
    // armazenamento cheio ou bloqueado: a venda continua, só não é guardada
  }
}
export function clearDraft(shiftId) {
  try {
    localStorage.removeItem(draftKey(shiftId));
  } catch {
    // ignora
  }
}
