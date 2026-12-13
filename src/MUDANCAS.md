# PDV Codex — análise, alterações e guia do backend

Como aplicar: copie o conteúdo da pasta `src/` deste pacote por cima do `src/` do projeto (arquivos novos e alterados).
Os demais arquivos do repositório não mudaram.

## 1. Análise do repositório (o que foi encontrado)

Stack: React 19 + Vite + Tailwind 4, uma única tela (Vendas). Produtos e gerentes estavam fixos no código (`App.jsx`); nada era salvo.

Erros reais:
1. **`CartPanel` importava `framer-motion`**, que não está no `package.json` (o pacote instalado é `motion`). O build quebra.
2. **Contador de itens com valor "velho"**: o leitor de código de barras (listener global) usava o `orderCounter` da primeira renderização. Depois de ler 2 produtos, itens diferentes recebiam o mesmo índice, e desconto/cancelamento atingia mais de uma linha.
3. **Efeito colateral dentro do `setCartItems`** (chamava `setOrderCounter` dentro da função de atualização), que o `StrictMode` executa duas vezes e pula números.
4. **Modais com texto ilegível**: `bg-slate-900` sem cor de texto definida, então os títulos ficavam pretos sobre fundo escuro. Tamanhos e fontes variavam de modal para modal.
5. **Quantidade sem validação** (aceitava 0, negativo, vazio) e o modal de quantidade criava linha duplicada para um produto já no carrinho.
6. **Desconto sem validação**: aceitava negativo ou maior que o preço (total negativo). Era por unidade, sem aviso.
7. **Busca sem resposta** quando nada era encontrado; o listener de leitura também disparava com modais abertos.
8. **`Sidebar` com classes quebradas** (`p - 4 rounded - xl ...` com espaços), então o estilo do botão não aplicava.
9. Código morto: atalhos de seta do modal de desconto sem destaque visual, `isAuthenticated` nunca lido, `totalDiscount` sempre 0.
10. Segurança: senhas de gerente em texto puro no front e conferidas no navegador. Qualquer um via a senha no código-fonte.
11. Operador "Maria Silva" e "Caixa Aberto" fixos no `Header`.

Configuração e dependências (**já aplicado**, ver seção 7):
- `package.json` tinha ~60 dependências não usadas (MUI, Emotion, react-slick, react-dnd, vaul, radix, etc.) e ~50 componentes em `components/ui/` que ninguém importava. Ficaram só as 4 dependências que o código usa.
- `peerDependencies` pedia React 18.3.1 (o projeto usa 19) e `pnpm.overrides` fixava vite 6.3.5 (o `@vitejs/plugin-react` 6 exige vite 8). Removidos.
- `vite.config.js` usava `__dirname`, que não existe em módulos ES (erro do `npm run lint`). Corrigido.
- `App.css` não era importado em lugar nenhum.
- Preços eram decimais (`10.5`); agora são centavos inteiros.

## 2. O que foi feito (por pedido)

| Pedido | Como ficou |
|---|---|
| Botão de fechar nos modais | Novo `Modal.jsx` com X, tecla Esc e clique fora. Todos os modais usam ele. |
| Fontes, tamanhos e cores dos modais | Título `text-xl font-semibold`, subtítulo `text-sm`, campos `text-base`, botões padronizados. Cores vêm do tema (`lib.js`), legíveis no claro e no escuro. |
| Cartão em Crédito e Débito | `CartPanel` tem 4 formas: Dinheiro, Crédito, Débito, PIX (`dinheiro`, `credito`, `debito`, `pix`). |
| Desconto na compra toda | O botão "Desconto na compra" (antes "Desconto") pede senha admin e aplica sobre o total. Dá para remover no resumo. |
| Desconto por produto | Agora é só **clicar na linha do produto**. Pede senha admin, depois valor em R$ ou %. |
| Senha admin em descontos e cancelamentos | `AdminAuthModal` (matrícula + senha admin) em: desconto no item, desconto na compra, cancelar item, cancelar venda. |
| Login do operador com autorização do admin | Nova `LoginScreen`: matrícula e senha do operador **e** do administrador para abrir o caixa. Botão "Fechar caixa" no cabeçalho (ver abaixo). |
| Fechar o caixa | Bloqueado enquanto houver venda ativa (aviso "Há uma venda em andamento": finalize ou cancele antes). Sem venda ativa, exige matrícula e senha do administrador (`action: 'close-shift'`). Se o backend recusar, o caixa continua aberto. |
| Pagamento dividido e troco | A compra pode ser paga em partes, com meios diferentes ou repetidos (pix + dinheiro, crédito + débito, pix + pix, débito + débito...). Cada pagamento abre o `PaymentModal` com o restante já preenchido; no dinheiro mostra o **troco a devolver**. Só finaliza com restante R$ 0,00. Detalhes na seção 8. |
| Dados do PostgreSQL | Todo acesso a dados está em `api.js`. Hoje é mock; cada função documenta a rota e as regras (seção 4). |

Melhorias extras:
- Estado do App simplificado: um único `modal` no lugar de ~25 estados; sem contador de ordem (cada linha tem `lineId`).
- Dinheiro em centavos; quantidade decimal (kg) com até 3 casas.
- Código de barras ou código interno exato entra direto no carrinho; mensagem quando não encontra; campo de busca sempre refocado ao fechar modais.
- Mudar o carrinho desfaz o desconto da compra (o admin autorizou aquele valor para aquele carrinho).
- Venda com `clientSaleId` (evita venda duplicada em reenvio) e mensagem de erro quando o registro falha.
- Cancelamentos são gravados no backend **antes** de remover (trilha antifraude).
- Removido o `framer-motion` do painel de pagamento (usa transições CSS); tema centralizado; `Sidebar` corrigida.

## 3. Arquivos

Novos: `src/lib.js`, `src/api.js`, `src/components/Modal.jsx`, `AdminAuthModal.jsx`, `DiscountModal.jsx`, `LoginScreen.jsx`, `PaymentModal.jsx`.
Reescritos: `src/App.jsx`, `components/CartPanel.jsx`, `components/SuccessModal.jsx`.
Removido (se você já copiou a versão anterior): `components/CashModal.jsx`.
Ajustados: `components/Header.jsx` (operador real, botão Fechar caixa), `components/Sidebar.jsx` (import e classes).

## 4. Backend: como ligar

`.env`: `VITE_USE_MOCK=false`, `VITE_API_URL=https://seu-backend/api`, `VITE_CAIXA_ID=1`. Depois apague o bloco MOCK no fim de `api.js`.

| Função (`api.js`) | Rota | Quando é chamada | O que o servidor faz |
|---|---|---|---|
| `openShift` | `POST /shifts/open` | Login do operador | Confere hash do operador **e** do admin; cria `shifts`; devolve token. |
| `closeShift` | `POST /shifts/close` | Fechar caixa (após senha admin) | Confere o `authId` (ação `close-shift`, admin, turno, uso único), grava `closed_at`, invalida o token. |
| `authorizeAdmin` | `POST /authorizations` | Descontos, cancelamentos e fechar o caixa | Confere o admin, grava auditoria, devolve `authId` (uso único, curto prazo). |
| `searchProducts` | `GET /products/search?q=` | Busca / leitor | Busca por EAN, código e descrição (ativos, máx. 50). |
| `registerSale` | `POST /sales` | Finalizar venda | Transação única: valida, grava venda e itens, desconta estoque. |
| `registerCancellation` | `POST /cancellations` | Cancelar item ou venda | Grava a trilha de auditoria. |

Regras importantes:
1. **Segurança:** senhas com argon2/bcrypt, limite de tentativas, token em toda rota, erros em JSON `{ "message": "..." }`. As senhas do mock são só para demonstração.
2. **`POST /sales`** em uma transação: (a) `clientSaleId` repetido devolve a venda existente; (b) recalcular preços, descontos e total no servidor; (c) conferir cada `authId` (admin válido, mesmo turno, ação certa, não usado); (d) gravar preço e **custo** do momento; (e) `UPDATE products SET stock = stock - qtd` **sem trava**: o estoque pode ficar negativo e o gerente corrige depois.
3. Esta tabela de vendas alimenta o dashboard (vendas por caixa; clientes atendidos = nº de vendas). Por isso `caixaId` vai em toda venda.
4. Sessão expirada (401) no meio do turno: tratar no front voltando para a tela de login (ponto marcado em `api.js`).

Payload de `registerSale`:
```json
{ "clientSaleId": "…", "caixaId": 1,
  "items": [{ "productId": "1", "quantity": 2, "unitPrice": 1050, "discount": 100, "discountAuthId": "…", "lineTotal": 2000 }],
  "subtotal": 2100, "itemDiscounts": 100, "saleDiscount": 0, "saleDiscountAuthId": null, "total": 2000,
  "payments": [ { "method": "pix", "amount": 1200, "cashReceived": null, "change": null },
                { "method": "dinheiro", "amount": 800, "cashReceived": 1000, "change": 200 } ] }
```

Tabelas sugeridas (PostgreSQL). **Todas** levam `tenant_id` (SaaS multi-tenant, seção 9) e as chaves únicas são por tenant:
```sql
users(id, tenant_id, registration, name, role check (role in ('operator','admin','owner')), password_hash, active,
      unique (tenant_id, registration))
caixas(id, tenant_id, name)
shifts(id, tenant_id, caixa_id, operator_id, authorized_by, opened_at, closed_at)
products(id, tenant_id, ean, internal_code, description, price_cents, cost_cents, category, unit,
         stock numeric(12,3), active, unique (tenant_id, ean), unique (tenant_id, internal_code))
sales(id, tenant_id, client_sale_id, shift_id, caixa_id, operator_id, subtotal_cents, item_discounts_cents,
      sale_discount_cents, sale_discount_auth_id, total_cents, created_at, unique (tenant_id, client_sale_id))
sale_payments(id, tenant_id, sale_id, method check (method in ('dinheiro','credito','debito','pix')),
      amount_cents check (amount_cents > 0), cash_received_cents, change_cents,
      check ( (method = 'dinheiro' and cash_received_cents >= amount_cents
               and change_cents = cash_received_cents - amount_cents)
           or (method <> 'dinheiro' and cash_received_cents is null and change_cents is null) ))
sale_items(id, tenant_id, sale_id, product_id, quantity numeric(12,3), unit_price_cents, unit_cost_cents, discount_cents, discount_auth_id)
admin_authorizations(id uuid, tenant_id, admin_id, shift_id, action, context jsonb, created_at, used_at)
cancellations(id, tenant_id, shift_id, type ('item'|'sale'|'payment'), items jsonb, payments jsonb, auth_id, created_at)
```
Não crie `CHECK (stock >= 0)`. Índices: btree em `ean` e `internal_code`; `pg_trgm` (GIN) em `description`.

## 5. Credenciais de demonstração (mock)

Operadores: `1001` / `1001` (Maria Silva), `1002` / `1002`. Administradores: `1234` / `4321`, `5678` / `8765`.

## 6. Verificação e pendências

- O ESLint do projeto passa sem erros nos arquivos novos (a versão original tinha 2 erros e 1 aviso).
- **Não consegui rodar `vite build` nem testar na tela**, porque o `node_modules` enviado tem binários do Windows. Rode `npm run dev` e teste os fluxos: login, busca, desconto por item e por compra, cancelamentos, os 4 pagamentos.
- Não implementado (sugestões): remover desconto de um item já aplicado, parcelas no crédito, unidade de medida por produto (kg, un), tela de sessão expirada.

## 7. Limpeza de configuração (aplicada)

Arquivos entregues: `package.json` (novo) e `vite.config.js` (corrigido).

Dependências (`dependencies`): `react`, `react-dom`, `lucide-react`, `motion`. As demais eram usadas só por `components/ui/` ou por nada.
Dependências de desenvolvimento: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, ESLint e seus plugins, `@types/react` e `@types/react-dom`. `postcss` e `autoprefixer` saíram (o Tailwind 4 pelo plugin do Vite não precisa).

Remover do repositório:
```bash
git rm -r src/components/ui src/components/figma src/App.css postcss.config.mjs
```
`postcss.config.mjs` só exportava `{}` (não causava conflito; foi removido por não servir para nada).

Depois de substituir `package.json` e `vite.config.js`, reinstale para atualizar o `package-lock.json` (o atual ficou desatualizado):
```bash
npm install
npm run lint
npm run build
```
Não mexi no `pnpm-workspace.yaml` (só lista `.`). Como o projeto tem `package-lock.json`, o gerenciador em uso é o npm; se não usa pnpm, pode apagar o arquivo.

Verificação: `eslint .` no projeto inteiro (já sem `components/ui`) passa com 0 erros e 0 avisos. Conferi que nenhum arquivo restante importa pacote removido. **Não consegui rodar `vite build`** (binários do Windows no `node_modules` enviado): rode o build antes de commitar.

## 8. Pagamento dividido e troco

Fluxo: clicar em um meio (Dinheiro, Crédito, Débito, PIX) → `PaymentModal` (valor deste meio, já preenchido com o restante; atalhos "Restante" e "Metade") → "Confirmar pagamento" → a linha entra em "Pagamentos lançados". Repita até o **Restante** chegar a R$ 0,00; só então "Finalizar venda" habilita. O mesmo meio pode repetir (pix + pix, débito + débito, crédito + débito + dinheiro...).
No dinheiro o operador informa o valor recebido e vê o troco (recebido − valor daquela linha). O **troco total** fica em destaque antes de finalizar e de novo na tela de venda concluída.

Regras do PDV:
1. A soma dos pagamentos tem de ser exatamente o total da compra (centavos inteiros). Um pagamento nunca passa do restante.
2. **Com pagamentos lançados, a venda não muda**: não dá para adicionar produto, cancelar item ou dar desconto (o total ficaria diferente do que já foi cobrado). O PDV avisa para remover os pagamentos antes.
3. **Remover um pagamento lançado exige senha admin** (`cancel-payment`) e grava um registro de cancelamento, pois pode ser uma cobrança já aprovada na maquininha. Cancelar a venda inteira também apaga os pagamentos e registra quais foram descartados.
4. Cartão e PIX são confirmados manualmente pelo operador (o PDV não se integra à maquininha). O modal avisa para confirmar só depois da aprovação.
5. Aviso de troco alto (acima de R$ 100,00, constante `HIGH_CHANGE` em `PaymentModal.jsx`) para pegar digitação errada.

Backend (`api.registerSale`, tabela `sale_payments` na seção 4):
- Em uma transação: a soma de `payments[].amount` deve ser **igual** a `total` (total 0 = lista vazia); cada `amount > 0`; no dinheiro recalcular `change = cashReceived − amount`; recusar se divergir.
- O `CHECK` da tabela garante a regra do dinheiro por linha. A soma por venda não cabe em um `CHECK`: valide na transação e rode como alerta diário
  `SELECT s.id FROM sales s JOIN sale_payments p ON p.sale_id = s.id GROUP BY s.id, s.total_cents HAVING sum(p.amount_cents) <> s.total_cents;` (deve voltar vazio).
- Vendas e pagamentos são imutáveis (`REVOKE UPDATE, DELETE` para o usuário da aplicação). Correção = estorno, nunca edição.

Como o dashboard deve usar:
- **Receita = `sales.total_cents`.** Por meio de pagamento: `sum(amount_cents)` de `sale_payments` agrupado por `method`. O troco nunca entra na receita.
- **Clientes atendidos = número de vendas**, não de pagamentos (uma venda em 3 pagamentos é 1 cliente).
- Dinheiro esperado na gaveta de um turno: `sum(amount_cents)` dos pagamentos `method = 'dinheiro'` das vendas do turno (já líquido de troco, porque `amount` é o que ficou na gaveta) mais o fundo de caixa, se existir. Compare com a contagem física.
- `cash_received_cents` e `change_cents` servem só para conferência e auditoria.

Sugestões para o próximo passo (não implementadas): integração com maquininha/TEF (confirmação automática e guarda do NSU/código de autorização em `sale_payments`), fundo de caixa na abertura, contagem do dinheiro no fechamento com a diferença registrada, sangria e suprimento com senha admin.

## 9. SaaS multi-tenant, login único e PWA (requisitos e próximos passos)

Nada disso exigiu mudança nas telas ainda; o que está pronto e o que falta:

**Multi-tenant**
- O front **nunca** envia o tenant: ele vem no token. O backend lê o `tenant_id` do token em toda requisição e nunca de dados enviados pelo cliente.
- Todas as tabelas têm `tenant_id` (seção 4). Reforce com Row Level Security no PostgreSQL:
  `ALTER TABLE sales ENABLE ROW LEVEL SECURITY; CREATE POLICY isolamento ON sales USING (tenant_id = current_setting('app.tenant_id')::uuid);`
  e, no início de cada transação, `SET LOCAL app.tenant_id = '<do token>'`. O mesmo vale para as tabelas do dashboard e do estoque.
- Operadores e administradores são usuários do tenant; o dono entra como `owner`, que a regra de "administrador" aceita.

**Login único (primeiro repositório)**
- Proposta: o dono entra no login da plataforma, escolhe o PDV e a plataforma entrega ao PDV um código de curta duração (troca por token no backend, no estilo OIDC/authorization code). O PDV fica associado àquele tenant naquele dispositivo.
- A abertura de turno continua pedindo operador e administrador do tenant (`openShift`), então os funcionários não precisam da conta do dono.
- A tela `LoginScreen` atual vira a segunda etapa (abertura de caixa); a entrada inicial viria do login da plataforma.

**PWA (PDV e dashboard)**
- Itens necessários: `manifest`, service worker (sugestão: `vite-plugin-pwa`) e HTTPS. Primeira versão **somente online**: o app é instalável e carrega rápido (cache dos arquivos estáticos), mas dados e vendas sempre vão ao servidor.
- **Nunca** colocar no cache respostas da API, autorizações ou `POST`.
- Antes do PWA, resolver no PDV: hoje o token do turno e o carrinho ficam só na memória, então recarregar a página ou atualizar o PWA perde os dois (o turno continua aberto no servidor). Guardar o turno (cookie `httpOnly` ou `sessionStorage`) e um rascunho do carrinho.
- Modo offline (segunda versão): fila de vendas em IndexedDB enviada com o `clientSaleId` (o backend já deduplica) e cache do catálogo. O estoque negativo permitido ajuda aqui. Autorizações de admin (descontos, cancelamentos, fechar caixa) exigem servidor e ficariam bloqueadas offline; abrir turno também seria só online. Horários devem ser sempre os do servidor.
