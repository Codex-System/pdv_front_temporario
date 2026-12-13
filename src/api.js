/**
 * CAMADA DE DADOS DO PDV  —  ÚNICO arquivo que conversa com o backend (PostgreSQL).
 *
 * Hoje roda com dados de demonstração (mock). Para ligar ao backend:
 *   1. crie .env com VITE_USE_MOCK=false, VITE_API_URL=https://seu-backend/api e VITE_CAIXA_ID=<id do caixa>
 *   2. implemente as rotas descritas em cada função abaixo (detalhes e SQL em MUDANCAS.md)
 *   3. apague o bloco "MOCK" no fim do arquivo
 *
 * REGRAS GERAIS DO BACKEND
 *  - Dinheiro em CENTAVOS (inteiro). Quantidade em NUMERIC(12,3) (kg e litros são decimais).
 *  - Nunca confiar em totais enviados pelo front: recalcular tudo no servidor.
 *  - Senhas sempre com hash (argon2/bcrypt), nunca em texto puro; limitar tentativas erradas.
 *  - Responder erros como JSON { "message": "texto para o operador" } com status 4xx/5xx.
 *  - 401 no meio do turno = sessão expirada: o front renova o token e, se não der, volta ao portal.
 *  - Login e TENANT vêm do login único (src/platform.js): o token leva o tenant. Nunca há tenant_id no corpo.
 */
import { api } from "./platform";

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
export const CAIXA_ID = Number(import.meta.env.VITE_CAIXA_ID ?? 1);

let currentShift = null; // turno aberto deste caixa (o backend também o conhece)

// Chamada autenticada (token e tenant vêm do login único, em platform.js).
const http = (path, { method = "POST", body } = {}) => api(path, { method, body });

/**
 * Abre o turno do caixa. Exige DUAS credenciais válidas: operador E administrador (autorização).
 * BACKEND: POST /shifts/open  body { caixaId, operator:{registration,password}, admin:{registration,password} }
 *  - conferir os dois hashes na tabela users (role 'operator' e role 'admin' ou 'owner', usuários ativos, MESMO tenant)
 *  - criar linha em shifts (caixa_id, operator_id, authorized_by, opened_at); impedir 2 turnos abertos no mesmo caixa
 *  - responder 401 { message } se qualquer credencial for inválida
 * @returns {Promise<{id:string, caixaId:number, operator:{id:string,name:string}, admin:{id:string,name:string}, openedAt:string}>}
 */
export async function openShift({ operator, admin }) {
  if (!USE_MOCK) return (currentShift = await http("/shifts/open", { body: { caixaId: CAIXA_ID, operator, admin } }));
  const op = check(operator.registration, operator.password, "operator");
  if (!op) return fail("Matrícula ou senha do operador inválida.");
  const ad = check(admin.registration, admin.password, "admin");
  if (!ad) return fail("Matrícula ou senha do administrador inválida.");
  currentShift = {
    id: uid(), caixaId: CAIXA_ID, openedAt: new Date().toISOString(),
    operator: { id: op.registration, name: op.name }, admin: { id: ad.registration, name: ad.name },
  };
  sessionStorage.setItem("mock-shift", JSON.stringify(currentShift));
  return delay(currentShift);
}

/**
 * Turno aberto deste caixa, ou null. Usado ao abrir ou recarregar o app (PWA): se houver turno aberto,
 * a venda continua de onde parou, sem novo login de operador.
 * BACKEND: GET /shifts/current?caixaId=  -> o turno aberto (mesmo formato de openShift) ou 404 se não houver.
 */
export async function getCurrentShift() {
  if (USE_MOCK) {
    const raw = sessionStorage.getItem("mock-shift");
    currentShift = raw ? JSON.parse(raw) : null;
    return delay(currentShift, 100);
  }
  try {
    currentShift = await http(`/shifts/current?caixaId=${CAIXA_ID}`, { method: "GET" });
  } catch (e) {
    if (e.status !== 404) throw e;
    currentShift = null;
  }
  return currentShift;
}

/**
 * Fecha o caixa (encerra o turno). Só acontece com autorização do administrador.
 * O front já bloqueia o fechamento com venda em andamento; o backend deve garantir o resto.
 * BACKEND: POST /shifts/close  body { authId }  (authId vem de authorizeAdmin com action 'close-shift')
 *  - conferir o authId: admin válido, mesmo turno, ação 'close-shift', ainda não usado; marcá-lo como usado
 *  - gravar closed_at em shifts
 *  - recusar (409) se o turno tiver venda não finalizada registrada no servidor, se existir esse conceito
 *  - se falhar, o caixa continua aberto e a mensagem aparece no modal
 */
export async function closeShift({ authId }) {
  if (USE_MOCK) {
    await delay(null, 150);
    sessionStorage.removeItem("mock-shift");
  } else {
    await http("/shifts/close", { body: { authId } });
  }
  currentShift = null;
}

/**
 * Valida a SENHA ADMIN para uma ação sensível (desconto, cancelamento ou fechar o caixa).
 * BACKEND: POST /authorizations  body { registration, password, action, context }
 *  - action: 'item-discount' | 'sale-discount' | 'cancel-item' | 'cancel-sale' | 'close-shift' | 'cancel-payment'
 *  - context: { lineId?, productId?, paymentId?, method?, amount? } (para auditoria)
 *  - exigir role 'admin' + hash correto; gravar em admin_authorizations (admin, turno, ação, contexto, data)
 *  - devolver authId (uuid, uso único e curto prazo). Ele volta em registerSale/registerCancellation
 *    e o servidor confere se o authId pertence àquela ação, àquele turno, e se ainda não foi usado.
 * @returns {Promise<{authId:string, admin:{id:string,name:string}}>}
 */
export async function authorizeAdmin({ registration, password, action, context }) {
  if (!USE_MOCK) return http("/authorizations", { body: { registration, password, action, context } });
  const ad = check(registration, password, "admin");
  if (!ad) return fail("Matrícula ou senha de administrador inválida.");
  return delay({ authId: uid(), admin: { id: ad.registration, name: ad.name } });
}

/**
 * Busca produtos por EAN, código interno ou descrição.
 * BACKEND: GET /products/search?q=...  — somente produtos ativos, limite de 50 resultados.
 *  - índices: btree em ean e internal_code; pg_trgm (GIN) em name
 *  - se houver correspondência EXATA de EAN, devolver só ela (leitor de código de barras)
 * @returns {Promise<Array<{id:string, ean:string, internalCode:string, name:string, price:number, category:string}>>}
 */
export async function searchProducts(query) {
  const q = query.trim().toLowerCase();
  if (!USE_MOCK) return http(`/products/search?q=${encodeURIComponent(q)}`, { method: "GET" });
  return delay(
    PRODUCTS.filter((p) => p.ean.includes(q) || p.internalCode.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)),
    80
  );
}

/**
 * Registra a venda finalizada.
 * BACKEND: POST /sales  — tudo em UMA transação do PostgreSQL:
 *  1. se clientSaleId já existe, devolver a venda existente (idempotência: evita venda duplicada em retry)
 *  2. recalcular preços, descontos e total no servidor; recusar se divergir do enviado
 *  3. conferir cada authId (discountAuthId / saleDiscountAuthId): admin válido, mesmo turno, ação certa, não usado
 *  4. PAGAMENTOS (a compra pode ser dividida, inclusive o mesmo meio repetido): a soma de payments[].amount deve ser
 *     IGUAL ao total (total 0 = lista vazia) e cada amount > 0. Em 'dinheiro': cashReceived >= amount e
 *     change = cashReceived - amount (recalcular e recusar se divergir). Nos demais meios, os dois são nulos.
 *     Gravar uma linha por pagamento em sale_payments.
 *  5. inserir sales + sale_items (guardar preço de venda e CUSTO do momento) e marcar authIds como usados.
 *     Vendas são imutáveis: sem UPDATE/DELETE; correção = novo registro de estorno.
 *  6. descontar estoque: UPDATE products SET stock = stock - qty — SEM trava, o estoque pode ficar negativo
 *     (o gerente corrige depois no sistema de estoque)
 * Esta mesma tabela alimenta o dashboard financeiro (vendas por caixa, clientes atendidos = nº de vendas).
 * A RECEITA é o total da venda (por meio de pagamento: o amount de cada linha). cashReceived e change servem só para
 * conferir o dinheiro do caixa. Cliente atendido = 1 venda, nunca 1 pagamento.
 * @param {{clientSaleId:string,
 *   items:Array<{productId:string, quantity:number, unitPrice:number, discount:number, discountAuthId:string|null, lineTotal:number}>,
 *   subtotal:number, itemDiscounts:number, saleDiscount:number, saleDiscountAuthId:string|null, total:number,
 *   payments:Array<{method:'dinheiro'|'credito'|'debito'|'pix', amount:number, cashReceived:number|null, change:number|null}>}} sale
 * @returns {Promise<{saleId:string|number}>}
 */
export async function registerSale(sale) {
  const payload = { ...sale, caixaId: CAIXA_ID, shiftId: currentShift?.id };
  if (!USE_MOCK) return http("/sales", { body: payload });
  const sumPaid = sale.payments.reduce((sum, p) => sum + p.amount, 0);
  const badPayment = (p) =>
    !(p.amount > 0) ||
    (p.method === "dinheiro"
      ? !(p.cashReceived >= p.amount) || p.change !== p.cashReceived - p.amount
      : p.cashReceived != null || p.change != null);
  if (sumPaid !== sale.total || sale.payments.some(badPayment)) return fail("Pagamentos inválidos: confira os valores e o troco.");
  console.info("[mock] POST /sales", payload);
  return delay({ saleId: ++mockSaleCounter }, 300);
}

/**
 * Registra o cancelamento autorizado de um item ou da venda inteira (trilha de auditoria antifraude).
 * BACKEND: POST /cancellations  body { type:'item'|'sale'|'payment', authId, items?:[{productId,quantity,unitPrice}],
 *   payments?:[{method,amount}] }  ('payment' = pagamento já lançado que foi removido; 'sale' inclui os pagamentos descartados)
 *  - gravar em cancellations (turno, operador, admin, itens, data); NÃO mexe no estoque (a venda nem foi finalizada)
 *  - se falhar, o front NÃO cancela o item (a ação precisa ficar registrada)
 */
export async function registerCancellation(data) {
  if (!USE_MOCK) return http("/cancellations", { body: data });
  console.info("[mock] POST /cancellations", data);
  return delay({ ok: true }, 100);
}

/* ============================= MOCK (apague quando o backend existir) ============================= */
// ATENÇÃO: senhas em texto puro SÓ existem aqui para demonstração. Nunca leve isso para produção.
const USERS = [
  { registration: "1001", name: "Maria Silva", role: "operator", password: "1001" },
  { registration: "1002", name: "João Souza", role: "operator", password: "1002" },
  { registration: "1234", name: "Gerente 1", role: "admin", password: "4321" },
  { registration: "5678", name: "Gerente 2", role: "admin", password: "8765" },
];
const check = (reg, pw, role) => USERS.find((u) => u.registration === reg && u.password === pw && u.role === role);
const delay = (v, ms = 250) => new Promise((r) => setTimeout(() => r(v), ms));
const fail = (msg) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), 250));
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
let mockSaleCounter = 0;

const P = (id, ean, internalCode, name, price, category) => ({ id, ean, internalCode, name, price: Math.round(price * 100), category });
const PRODUCTS = [
  P("1", "7891234567890", "CC2L", "Refrigerante Coca-Cola 2L", 10.5, "Bebidas"),
  P("2", "7891234567891", "CC2LF", "Refrigerante Coca-Cola 2L (frd 6)", 58, "Bebidas"),
  P("3", "7891234567892", "CC600", "Refrigerante Coca-Cola 600ml", 5.5, "Bebidas"),
  P("4", "7891234567893", "CC600F", "Refrigerante Coca-Cola 600ml (frd 12)", 60, "Bebidas"),
  P("5", "7891234567894", "CC200", "Refrigerante Coca-Cola 200ml", 2.5, "Bebidas"),
  P("6", "7891234567895", "CCZ2L", "Refrigerante Coca-Cola Zero 2L", 10.5, "Bebidas"),
  P("7", "7891234567896", "CCZ600", "Refrigerante Coca-Cola Zero 600ml", 5.5, "Bebidas"),
  P("8", "7891234567897", "ARZ5K", "Arroz 5kg", 25.9, "Alimentos"),
  P("9", "7891234567898", "FEJ1K", "Feijão 1kg", 7.8, "Alimentos"),
  P("10", "7891234567899", "MAC500", "Macarrão 500g", 4.5, "Alimentos"),
  P("11", "7891234567800", "CAF500", "Café 500g", 12.9, "Alimentos"),
  P("12", "7891234567801", "AGU1L", "Água 1.5L", 2.5, "Bebidas"),
  P("13", "7891234567802", "SUC1L", "Suco Del Valle 1L", 5.9, "Bebidas"),
  P("14", "7891234567803", "PAO", "Pão Francês", 15, "Padaria"),
  P("15", "7891234567804", "LEI1L", "Leite 1L", 4.8, "Laticínios"),
];
