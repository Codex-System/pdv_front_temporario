# Repositório 2: PDV (PDV_Codex_2)

Copie o conteúdo desta pasta por cima do repositório do PDV (a estrutura já é a mesma).

| Arquivo | Ação |
|---|---|
| `package.json`, `vite.config.js` | substituem os atuais (limpeza de dependências) |
| `src/App.jsx`, `src/api.js`, `src/lib.js` | substituem |
| `src/components/CartPanel.jsx`, `SuccessModal.jsx`, `Header.jsx`, `Sidebar.jsx` | substituem |
| `src/platform.js`, `src/pwa.js` | novos (login único e registro do PWA) |
| `src/components/Modal.jsx`, `AdminAuthModal.jsx`, `DiscountModal.jsx`, `LoginScreen.jsx`, `PaymentModal.jsx` | novos |
| `public/*` | novos (manifest, sw.js e ícones do PWA) |
| `MUDANCAS.md` | documentação completa das alterações |

## Passos
1. Remover o que não é mais usado (e `CashModal.jsx`, se você copiou uma versão anterior):
   `git rm -r src/components/ui src/components/figma src/App.css postcss.config.mjs`
2. `npm install` (atualiza o `package-lock.json`), depois `npm run lint` e `npm run dev`.
3. Duas edições manuais (o `index.html` e o `main.jsx` são seus):
   - `index.html`, dentro de `<head>`:
     ```html
     <link rel="manifest" href="/manifest.webmanifest" />
     <meta name="theme-color" content="#1E3A8A" />
     <link rel="apple-touch-icon" href="/icon-192.png" />
     ```
   - `src/main.jsx`: `import { registerServiceWorker } from "./pwa";` e, depois dos imports, `registerServiceWorker();`

## Demonstração (mock)
Operadores `1001`/`1001` e `1002`/`1002`; administradores `1234`/`4321` e `5678`/`8765`.
Backend: `.env` com `VITE_USE_MOCK=false`, `VITE_API_URL`, `VITE_PORTAL_URL`, `VITE_APP_ID=pdv`, `VITE_CAIXA_ID=1`. Rodar na porta 5174.
