/**
 * SDK DA PLATAFORMA: login único (SSO), tenant e chamadas autenticadas.
 * Este MESMO arquivo é copiado em cada app (PDV e Estoque/Dashboard) como src/platform.js.
 * Visão geral completa em CONEXAO.md.
 *
 * Como funciona
 *  1. O dono entra no portal (repositório de login). O portal chama POST /apps/launch e redireciona para
 *     https://app-destino/#code=XYZ (código de uso único, ~60 s, no fragmento da URL para não ir a logs).
 *  2. startSession() troca o código por um token de acesso curto (POST /sso/exchange) e tira o código da URL.
 *  3. O backend também grava um cookie httpOnly de renovação. Ao recarregar a página ou reabrir o PWA,
 *     startSession() usa POST /sso/refresh e a pessoa continua logada, sem passar pelo portal.
 *  4. O token de acesso fica SÓ em memória (nunca em localStorage). O tenant vai dentro do token:
 *     o front nunca envia tenant_id e o backend nunca o aceita vindo do cliente.
 *
 * Variáveis de ambiente (.env de cada app):
 *   VITE_USE_MOCK=false            usa o backend de verdade
 *   VITE_API_URL=https://api.seudominio.com   base da API (precisa liberar CORS com credentials)
 *   VITE_PORTAL_URL=https://app.seudominio.com   onde está o login
 *   VITE_APP_ID=pdv | estoque       qual app é este (o backend confere se o tenant contratou)
 */
const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const API = import.meta.env.VITE_API_URL ?? "/api";
const PORTAL_URL = import.meta.env.VITE_PORTAL_URL ?? "/";
const APP_ID = import.meta.env.VITE_APP_ID ?? "app";

let session = null; // { accessToken, expiresAt, tenant:{id,name}, user:{id,name,role} }
let refreshing = null;
let starting = null;

export const goToPortal = () => location.assign(PORTAL_URL);
export const getSession = () => session;
let onLost = goToPortal;
/** Troca o que acontece quando a sessão acaba de vez (padrão: voltar ao portal). */
export const setSessionLostHandler = (fn) => { onLost = fn; };

function store(data) {
  session = data && { ...data, expiresAt: Date.now() + (data.expiresIn ?? 900) * 1000 };
  return session;
}

async function request(path, { method = "POST", body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    credentials: "include", // envia o cookie de renovação
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || `Erro ${res.status}`), { status: res.status });
  return data;
}

// BACKEND: POST /sso/refresh { app } — usa o cookie httpOnly; devolve { accessToken, expiresIn, tenant, user }
// ou 401 se o cookie não existe, expirou ou foi revogado (dispositivo removido no portal).
function refresh() {
  refreshing ??= request("/sso/refresh", { body: { app: APP_ID } })
    .then(store, () => store(null))
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function begin() {
  if (USE_MOCK) {
    return store({ accessToken: "mock", expiresIn: 86400, tenant: { id: "demo", name: "Comércio Demo" }, user: { id: "owner", name: "Dono", role: "owner" } });
  }
  const code = new URLSearchParams(location.hash.slice(1)).get("code");
  if (!code) return refresh();
  history.replaceState(null, "", location.pathname + location.search); // o código sai da URL na hora
  try {
    // BACKEND: POST /sso/exchange { code, app } — código de uso único e curto, ligado ao app e ao usuário.
    // Confere se o tenant contratou o app (tenant_apps). Grava o cookie httpOnly (SameSite=Lax) de renovação.
    return store(await request("/sso/exchange", { body: { code, app: APP_ID } }));
  } catch {
    return store(null);
  }
}

/** Chame uma vez ao abrir o app. Devolve a sessão { tenant, user } ou null (aí use goToPortal()). */
export function startSession() {
  starting ??= begin(); // idempotente (o StrictMode do React chama os efeitos duas vezes em desenvolvimento)
  return starting;
}

/**
 * Chamada autenticada à API. Renova o token antes de vencer e tenta de novo uma vez se vier 401.
 * Sem sessão válida, chama o handler de sessão perdida (padrão: volta ao portal).
 */
export async function api(path, { method = "POST", body } = {}) {
  if (!session || Date.now() > session.expiresAt - 30_000) await refresh();
  if (!session) {
    onLost();
    throw new Error("Sessão expirada. Entre novamente.");
  }
  try {
    return await request(path, { method, body, token: session.accessToken });
  } catch (e) {
    if (e.status !== 401) throw e;
    if (await refresh()) return request(path, { method, body, token: session.accessToken });
    onLost();
    throw e;
  }
}

/** Sai de todos os apps deste dispositivo. BACKEND: POST /sso/logout — revoga o cookie de renovação. */
export async function logout() {
  try {
    await request("/sso/logout", { token: session?.accessToken });
  } catch {
    // mesmo sem resposta do servidor, a sessão local é encerrada
  }
  store(null);
  starting = null;
  goToPortal();
}
