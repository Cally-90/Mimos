# Mimos — links de pagamento com carteira de vendedor

Plataforma SaaS em **Next.js 14 (App Router) + TypeScript + Tailwind/shadcn**, **Supabase** (Postgres, Auth, Storage, Realtime e RLS) e **Stripe** (Connect Express, Products, Prices, Payment Links, Transfers e Webhooks). Não há dados fictícios: todos os ecrãs leem a base de dados e todos os pagamentos são criados na Stripe.

## Modelo financeiro implementado

O modelo usa **separate charges and transfers**:

1. O comprador paga no Checkout/Payment Link criado na **conta Stripe da plataforma**.
2. O webhook confirma a venda e chama `record_paid_checkout`, que grava venda e `sale_credit` na mesma transação, com `valor líquido = bruto − comissão` e `available_at = agora + HOLD_DAYS`.
3. O saldo disponível é sempre `SUM(ledger.amount)` para entradas cujo `available_at` já passou. O browser nunca envia nem define saldos.
4. Um pedido de saque cria atomicamente `withdrawal_requests(pending)` e `withdrawal_hold` negativo. Rejeição/cancelamento devolve o valor com `withdrawal_rejected`.
5. O admin aprova primeiro para `approved` e depois cria `stripe.transfers.create` com **idempotency key = ID do pedido**. Só então o pedido passa a `paid` e é inserido `withdrawal_paid` (valor zero, porque o `withdrawal_hold` já debitou o saldo). Se a ligação cair entre Stripe e Postgres, repetir a aprovação reutiliza a mesma chave e conclui o mesmo pedido sem duplicar dinheiro.
6. Reembolsos são processados com bloqueio da venda e geram `refund_debit` proporcional ao valor líquido originalmente creditado.

Todos os valores monetários são inteiros em cêntimos. `ledger` e `audit_log` não têm `UPDATE`/`DELETE` para os papéis da aplicação. Os limites de saque são lidos de `platform_settings` dentro da função SQL, nunca dos argumentos do browser.

## Estrutura principal

```text
src/
  app/
    (auth)/                 login, registo e recuperação
    dashboard/              dashboard, produtos, vendas, saques e settings
    admin/                  backoffice com dupla proteção
    api/                    route handlers (auth, Stripe, produtos, saques, admin)
  components/               UI, dashboard, gráficos, admin e PaymentProgress
  lib/
    supabase/               clientes SSR, browser e service role
    stripe/                 SDK, Payment Links e transfers idempotentes
    email/                  Resend
    money.ts                comissão, retenção e settings
    validations.ts          schemas Zod partilhados
supabase/migrations/        schema, RLS, funções transacionais e Storage
src/tests/                  testes Vitest dos fluxos críticos
```

## Pré-requisitos

- Node.js 20+ e npm
- Projeto [Supabase](https://supabase.com)
- Conta Stripe com Connect ativado
- Conta Resend e domínio de envio verificado (para produção)
- [Stripe CLI](https://docs.stripe.com/stripe-cli) para webhooks locais
- Supabase CLI opcional, para aplicar migrations por terminal

## 1. Instalação

```bash
npm install
cp .env.example .env.local
npm run dev
```

A aplicação fica em `http://localhost:3000`.

## 2. Projeto Supabase já provisionado

Este repositório está ligado ao projeto Supabase **Mimos** (`kyzdwppqtmvumxitfgjz`, região `eu-west-1`), já configurado:

| Item | Estado |
|---|---|
| Migration `20261202000000_initial.sql` | Aplicada: 9 tabelas, 23 funções, RLS em todas as tabelas |
| Buckets Storage | `product-images` e `avatars` (públicos, 5 MB, JPEG/PNG/WebP) |
| Realtime | Publicação `supabase_realtime` inclui `public.sales` |
| Auth | Email/senha ativo, confirmação de email exigida, rotação de refresh tokens |
| Password mínimo | **10 caracteres** (definido no projeto; o Zod também exige 10) |
| Rate limit de email | 30/hora no projeto; o limitador da aplicação continua a aplicar 5/15 min por IP |
| Redirect URLs | `http://localhost:3000/**` e `https://*.vercel.app/**` (ajustar no domínio final) |
| Google OAuth | **Pendente**: falta o Client ID/Secret do Google Cloud |
| Email transacional | SMTP de teste do Supabase (poucos emails/hora). Configure SMTP próprio antes de produção |

### Pontos de atenção confirmados no projeto real

- **GRANTs explícitos são obrigatórios.** Neste projeto os *default privileges* não concedem `SELECT`/`INSERT`/`UPDATE`/`DELETE` aos roles `anon`, `authenticated` e `service_role` em tabelas novas. A migration termina com o bloco *Privilégios explícitos para os roles da API*; sem ele o PostgREST devolve `permission denied`. O teste `privilégios dos roles da API no Postgres` falha se esse bloco for removido.
- **`auth.uid()` deriva de `request.jwt.claims`.** Em testes SQL manuais use `select set_config('request.jwt.claims', '{"role":"authenticated","sub":"<uuid>"}', true)` e depois `set local role authenticated`.
- **A service role não escreve saques, configurações, auditoria nem ledgers existentes.** Só funções `security definer` movem dinheiro.
- **`storage.objects` não é apagado por cascade com a conta, e o Supabase bloqueia `DELETE` direto nessa tabela.** Por isso `DELETE /api/account` remove os ficheiros pela Storage API (service role) **antes** de chamar `delete_own_account()`; se a limpeza falhar, a conta não é apagada e o pedido devolve 503 para poder ser repetido.

### Aplicar ou reaplicar a migration

```bash
supabase link --project-ref kyzdwppqtmvumxitfgjz
supabase db push
```

Alternativa: executar integralmente `supabase/migrations/20261202000000_initial.sql` no SQL Editor. As partes `create or replace` são idempotentes, mas as `create table` iniciais exigem uma base limpa.

### Validar o schema aplicado

```sql
-- deve devolver 9 tabelas e 4 policies de storage
select count(*) from pg_tables where schemaname = 'public';
select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects';

-- privilégios: authenticated lê mas não escreve dados financeiros
select relname,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,
       has_table_privilege('authenticated', c.oid, 'INSERT') as auth_insert
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by relname;
```

## 3. Criar e configurar o Supabase (projeto novo)



1. Crie um projeto Supabase e copie **Project URL**, **anon key** e **service role key** para `.env.local`.
2. Aplique a migration:

   ```bash
   supabase link --project-ref SEU_PROJECT_REF
   supabase db push
   ```

   Alternativa: execute integralmente `supabase/migrations/20261202000000_initial.sql` no SQL Editor.

3. Em **Authentication → Sign In / Providers**:
   - ative Email e exija confirmação de email (`Confirm email`);
   - ative Google e configure o OAuth Client ID/Secret.
4. Em **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` em desenvolvimento;
   - Redirect URLs: `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/confirm` e, em produção, os equivalentes HTTPS.
5. Para templates de email com `token_hash`, use:
   - confirmação: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
   - recovery: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`

   O template padrão `{{ .ConfirmationURL }}` também funciona com `/auth/callback`, desde que o redirect esteja autorizado.
6. A migration cria os buckets públicos `product-images` e `avatars` e concede os GRANTs explícitos, com limite de 5 MB e políticas por pasta do utilizador. As sessões usam cookies `httpOnly`; o dashboard obtém em `/api/auth/token` apenas o token em memória necessário para o Realtime.
7. Para promover o primeiro administrador, execute SQL direto (a UI nunca altera roles):

   ```sql
   update public.profiles
      set role = 'admin'
    where email = 'admin@seudominio.com';
   ```

## 4. Configurar Google OAuth

Na Google Cloud Console:

1. Crie um OAuth Client do tipo **Web application**.
2. Authorized JavaScript origin: `http://localhost:3000` e o domínio de produção.
3. Authorized redirect URI: o callback apresentado pelo Supabase, normalmente:
   `https://SEU_PROJECT_REF.supabase.co/auth/v1/callback`.
4. Copie Client ID/Secret para o provider Google do Supabase.

## 5. Configurar Stripe Connect

1. No Dashboard Stripe, ative **Connect** e o tipo de conta **Express**.
2. Em Settings → Connect, configure branding, países e as capabilities `card_payments` e `transfers`.
3. Confirme que a conta da plataforma pode criar transfers para contas connected no país dos vendedores.
4. Use uma chave `sk_test_…` em desenvolvimento. Para produção, use conscientemente:

   ```dotenv
   STRIPE_MODE=live
   STRIPE_SECRET_KEY=sk_live_...
   ```

   A aplicação valida que o prefixo da chave corresponde a `STRIPE_MODE`.

## 6. Variáveis de ambiente

Todas estão documentadas em `.env.example`.

| Variável | Finalidade |
|---|---|
| `NEXT_PUBLIC_APP_URL` | URL pública usada em redirects e emails |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente Supabase com RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Apenas operações privilegiadas no servidor; nunca no browser |
| `STRIPE_SECRET_KEY` / `STRIPE_MODE` | SDK Stripe e proteção contra mistura test/live |
| `STRIPE_WEBHOOK_SECRET` | Verificação de assinatura do webhook |
| `RESEND_API_KEY` / `EMAIL_FROM` | Emails transacionais |
| `ADMIN_ALERT_EMAIL` | Alertas de saques elevados |
| `COMMISSION_PERCENT` | Comissão por omissão (10%) |
| `HOLD_DAYS` | Retenção por omissão (7 dias) |
| `MIN_WITHDRAWAL` / `MAX_WITHDRAWAL` | Limites em cêntimos |
| `MAX_DAILY_WITHDRAWALS` | Limite diário por utilizador |
| `META_VOLUME` | Meta da barra de progresso em cêntimos |
| `ADMIN_WITHDRAWAL_ALERT` | Limiar de alerta ao admin |

O admin pode alterar comissão, retenção, limites, meta e limiar de alerta em `/admin/settings`; os valores na tabela `platform_settings` prevalecem sobre o ambiente.

## 7. Webhook local com Stripe CLI

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Copie o `whsec_…` apresentado para `STRIPE_WEBHOOK_SECRET` e reinicie o Next.js.

Eventos tratados:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.expired`
- `charge.refunded`
- `account.updated`
- `payment_intent.payment_failed`

Para testar o fluxo real:

1. Registe um utilizador e confirme o email (com SMTP de teste, confirme em Dashboard Supabase → Authentication → Users ou configure SMTP próprio).
2. Em `/dashboard/settings`, clique em **Ativar recebimentos** e conclua o onboarding Express de teste.
3. Crie um produto em `/dashboard/products`.
4. Abra o Payment Link e pague com o cartão de teste `4242 4242 4242 4242`, validade futura e CVC qualquer.
5. Verifique a venda, o crédito retido e o email. Após o período de retenção, o crédito passa a disponível.
6. Para reembolsar, use o pagamento na Stripe; o webhook cria o `refund_debit`.
7. Teste um saque e aprove-o em `/admin/withdrawals`.

> `stripe trigger checkout.session.completed` é útil para testar assinatura/idempotência, mas não contém o Payment Link da sua base de dados; o teste de crédito deve usar um checkout real criado pela aplicação.

## 8. Testes e qualidade

```bash
npm test          # testes unitários e route handlers
npm run typecheck # TypeScript estrito
npm run lint      # ESLint
npm run build     # build de produção
```

Os testes cobrem, entre outros:

- criação de Payment Link e bloqueio sem `charges_enabled`;
- cálculo de comissão/reembolso em inteiros;
- assinatura inválida e evento Stripe duplicado;
- crédito líquido no webhook;
- saque acima do saldo e pedidos paralelos;
- utilizador comum a tentar aprovar saque admin;
- aprovação repetida sem segunda transferência;
- idempotency key da transferência;
- RLS, `SELECT … FOR UPDATE` e imutabilidade do ledger/auditoria;
- integração da migration num Postgres real (PGlite): hold, saldo insuficiente, pedido duplicado, aprovação repetida, limites não confiáveis e anonimização na eliminação de conta;
- associação Connect apenas à conta criada/verificada no servidor, ignorando `acct_…` do browser;
- acessibilidade do `PaymentProgress`;
- matriz de GRANTs/RLS por role (o browser não escreve dados financeiros);
- limitador: 429 só quando o limite é excedido, 503 quando a base de dados está indisponível.

## 9. Deploy na Vercel

O projeto Vercel **`mimos`** (`prj_beyTruudoFGE4OqQbE9x8dHmpcy6`, team `lubra`) está ligado a `Cally-90/Mimos`.
O branch `arena/36d18178-mimos` está proposto no PR [#1](https://github.com/Cally-90/Mimos/pull/1); `main` ainda está no commit inicial.

Estado do deploy:

| Item | Estado |
|---|---|
| Framework | `nextjs` (estava `vite`, o que quebrava o build) |
| Output Directory | `.next` — deixá-lo em `dist` falha com `NEXT_OUTPUT_DIR_MISSING`; deixá-lo **vazio** faz o `vercel build` terminar sem instalar nem compilar |
| Variáveis públicas | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `STRIPE_MODE=test` (as antigas `VITE_*` foram apagadas) |
| `NEXT_PUBLIC_APP_URL` | `https://mimos-lubra.vercel.app` (production/preview) e `http://localhost:3000` (development) |
| Segredos | **Por configurar**: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_ALERT_EMAIL` |
| Domínio | `https://mimos-lubra.vercel.app` (domínio de produção do projeto, alvo de `NEXT_PUBLIC_APP_URL`) |
| Deploy de produção | `dpl_85eac9DdnZ9uprSVMJBU7k9jd1mf` (`READY`, `PROMOTED`, commit `93630a1`), alias `mimos-lubra.vercel.app`; 4 funções nodejs |
| `SUPABASE_SERVICE_ROLE_KEY` | Já configurada na Vercel (`sensitive`, Production + Preview) |

O deploy criado por API herda as `projectSettings` do projeto. Uma alteração ao `outputDirectory` só produz build real depois de um **novo** deploy; os deploys intermédios podem ficar `READY` sem terem compilado nada. Confirme sempre em *Build Logs* que aparecem as linhas `Running "install" command` e `Detected Next.js version`.

O build funciona mesmo sem segredos: `next build` não os expande (ver a chave `env` em `next.config.mjs`) e os clientes Stripe são criados em tempo de execução. Páginas públicas e login renderizam; as rotas que movem dinheiro respondem com erro de configuração até as chaves serem adicionadas.

### Sequência para ativar o ambiente completo

1. Adicione em **Project → Settings → Environment Variables** (Production e Preview) — a service role key já lá está:

   ```bash
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_... # do endpoint criado no passo 2
   RESEND_API_KEY=re_...
   EMAIL_FROM="Mimos <pagamentos@seudominio.com>"
   ADMIN_ALERT_EMAIL=admin@seudominio.com
   ```

2. Crie o webhook Stripe para `https://mimos-lubra.vercel.app/api/webhooks/stripe` com os eventos da secção 7.
3. No Supabase, em **Authentication → URL Configuration**, defina Site URL `https://mimos-lubra.vercel.app` e mantenha `https://mimos-lubra.vercel.app/**,https://mimos-git-arena-36d18178-mimos-lubra.vercel.app/**,http://localhost:3000/**` nos Redirect URLs. *(Já aplicado: `site_url` = `https://mimos-lubra.vercel.app`.)*
4. Redeploy (as variáveis só entram em builds novos).
5. Promova o primeiro admin por SQL (secção 3, passo 7) e teste um pagamento de teste + saque.

> **Estado em português claro:** o build de produção está bom, mas o URL responde com o login da Vercel enquanto a proteção estiver ativa. Enquanto as chaves Stripe/Resend não existirem, manter a proteção ativa é o mais seguro.

> **Deployment Protection:** o projeto está com `ssoProtection.deploymentType = all_except_custom_domains`, por isso os URLs `*.vercel.app` (incluindo o alias do branch) respondem com o ecrã de login da Vercel. Para partilhar o site publicamente, adicione um domínio próprio ao projeto ou desative a proteção em **Settings → Deployment Protection**.

### Promover um branch para produção

```bash
gh pr merge 1 --merge   # ou: git push origin arena/36d18178-mimos:main
```

### Deploy manual (CLI, alternativa)

1. Importe o repositório na Vercel.
2. Configure todas as variáveis de `.env.example` para Production (e Preview, se necessário).
3. Use `NEXT_PUBLIC_APP_URL=https://seu-dominio.com`.
4. No Supabase, atualize Site URL e Redirect URLs para o domínio final.
5. Na Stripe, crie um webhook de produção para:
   `https://seu-dominio.com/api/webhooks/stripe`, com os mesmos eventos.
6. Configure o `STRIPE_WEBHOOK_SECRET` do endpoint live e faça redeploy.
7. Execute a migration no projeto Supabase de produção antes de abrir tráfego.
8. Envie um pagamento real de baixo valor e teste saque/reembolso antes do lançamento.

## Checklist final de segurança

- [ ] `.env.local` e chaves reais não estão no Git; service role nunca usa prefixo `NEXT_PUBLIC_`.
- [ ] `STRIPE_MODE` e o prefixo `sk_test_`/`sk_live_` correspondem ao ambiente.
- [ ] Confirmação de email está ativa e Redirect URLs são apenas domínios controlados.
- [ ] O primeiro admin foi promovido por SQL direto; nenhum formulário altera `role`.
- [ ] RLS está ativa em todas as tabelas e as policies foram revistas no projeto real.
- [ ] O webhook valida assinatura e os eventos duplicados são ignorados por `stripe_events`.
- [ ] Payment Links não usam `transfer_data.destination` nem `application_fee_amount`.
- [ ] Saldos e comissões são calculados no servidor; nenhum valor monetário confia no cliente.
- [ ] `SELECT … FOR UPDATE`, limite diário e um pedido pendente por utilizador foram testados.
- [ ] Todas as escritas Stripe usam idempotency keys; a transferência usa o ID do saque.
- [ ] O endpoint de webhook é monitorizado e os erros 5xx alertam a equipa (Stripe faz retry).
- [ ] Resend tem SPF/DKIM configurados e `EMAIL_FROM` pertence ao domínio verificado.
- [ ] CSP/HSTS/headers foram verificados no domínio final e no preview.
- [ ] Backups e Point-in-Time Recovery do Supabase estão ativos.
- [ ] Foram testados reembolso parcial/total, saque rejeitado, conta suspensa e recuperação de senha.
- [ ] Existem alertas para falhas de webhook, emails e transferências Stripe.

## Notas operacionais

- Se criar tabelas novas, conceda explicitamente os privilégios aos roles da API: este projeto não aplica privilégios padrão.

- O modo teste é o padrão; nunca use cartões reais em test mode.
- A plataforma precisa de saldo Stripe disponível para transfers. Retenção e aprovação não substituem a gestão de tesouraria.
- Emails falhados são registados no servidor, mas não desfazem uma venda ou transferência já confirmada.
- O ledger é a fonte de verdade. Correções financeiras devem ser feitas por novos lançamentos `adjustment`, nunca por edição/remoção de linhas.
- Ao apagar uma conta, os ficheiros do Storage são removidos pela Storage API e depois o perfil e os produtos são eliminados; vendas, ledger e saques permanecem com a associação anonimizada (`ON DELETE SET NULL`), após validar saldo zero e ausência de saques pendentes/aprovados.
