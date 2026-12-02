# Mimos — Guia de ativação

**Site:** https://mimos-lubra.vercel.app
**Repositório:** https://github.com/Cally-90/Mimos (PR aberto: #1)
**Última atualização:** 2 de dezembro de 2026

Este documento diz-te, passo a passo, o que falta para a plataforma funcionar de ponta a ponta. Está escrito para ser seguido por ordem. Se saltares um passo, o seguinte falha.

---

## Antes de começar: a decisão que condiciona tudo

Antes de mexer em chaves, tens de decidir **teste ou live**. A escolha não é só técnica:

### Moçambique não é um país Stripe

A Stripe não aceita contas de empresas nem de residentes em Moçambique, e o Stripe Connect exige que a **plataforma** esteja num país suportado (EUA, Reino Unido, União Europeia, etc.). Isto significa:

- Não podes abrir uma conta Stripe **live** legítima com dados moçambicanos.
- Abrir a conta com dados de outro país sem lá teres a empresa é *misrepresentation* — a violação que leva mais rapidamente a **conta encerrada com fundos retidos** (90–180 dias).
- Os teus **vendedores** também não podem ter conta Express com país `MZ`; a Stripe recusa a criação da conta.
- Levantamentos para bancos moçambicanos só são possíveis por *cross-border payouts*, que exigem aprovação e têm restrições.

### As três opções reais

| Opção | O que é | Risco | Recomendado |
|---|---|---|---|
| **A. Modo teste** | `sk_test_`, sem dinheiro real | Zero bloqueio | ✅ **Agora** |
| **B. Empresa num país Stripe** | Entidade constituída (EUA/UK/PT) + banco local, plataforma operada por ela | Zero, é o caminho legítimo | ✅ Quando houver negócio |
| **C. Processador local** | M-Pesa / e-Mola via agregador (Paystack, Flutterwave, PesaPal) para vendedores em MZ | Zero | Só com reescrita da camada de pagamentos |

**Este guia assume a Opção A (teste).** É a única que podes executar hoje sem risco. A Opção B é a migração natural mais tarde, e mudar de A para B são 4 alterações de variáveis (ver Parte 4).

---

## Estado atual (já feito)

Não precisas de repetir nada desta lista:

- [x] Site em produção: `https://mimos-lubra.vercel.app` — deployment `dpl_31ZGvg4DnLMQ9sAHPKaMo9rTDa8g`, `READY`
- [x] Base de dados Supabase criada e migrada (9 tabelas, RLS, políticas, funções transacionais, 2 buckets de Storage)
- [x] Autenticação configurada: Site URL de produção, redirect URLs, confirmação de email ativa
- [x] Variáveis na Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`, `SUPABASE_SERVICE_ROLE_KEY` (sensitive)
- [x] `STRIPE_SECRET_KEY` criada com o **nome correto** (falta o deploy depois de a alterares)
- [x] Deployment Protection desativada — o site é público
- [x] Admin criado: **eduardamariazacarias@gmail.com** (`role = admin`, email confirmado)
- [x] 70 testes automáticos, typecheck, lint e build a passar

> **Aviso de segurança:** a chave `sk_live_51UgrQj...` foi colada no chat e ficou visível em texto simples no dashboard da Vercel (foi colocada no campo *Key* em vez de *Value*, e já foi apagada). **Roda-a em Developers → API keys → Roll key**, mesmo que decidas não a usar. Trata-a como comprometida.

---

# PARTE 1 — Stripe em modo teste

## Passo 1.1 — Ativar o Stripe Connect

1. Liga o **modo de teste** na Stripe (interruptor *Test mode*, canto superior direito).
2. Abre **https://dashboard.stripe.com/test/connect**.

   > Em modo de teste o Connect já está disponível — não precisas de aprovação de plataforma. É outra vantagem de começar em teste.

3. Se aparecer **Get started**, percorre o assistente: tipo de negócio *Plataforma/Marketplace*, nome **Mimos**, país e site `https://mimos-lubra.vercel.app`.
4. No fim deve aparecer o painel do Connect.

**Como sabes que está bem:** consegues ver *Connected accounts* no menu do Connect.

## Passo 1.2 — Copiar a chave secreta de teste

1. **Developers → API keys** (confirma que continuas em *Test mode*).
2. Em *Standard keys*, na linha **Secret key**, clica **Reveal**.
3. Copia o valor completo — começa por **`sk_test_`**.

**Não copiar:** a *Publishable key* (`pk_test_`). A app não a usa.

## Passo 1.3 — Pôr a chave na Vercel

1. Vai a **vercel.com → projeto `mimos` → Settings → Environment Variables**.
2. Na linha `STRIPE_SECRET_KEY` (já existe), clica nos **⋯ → Edit**.
3. No campo **Value**, cola a chave `sk_test_...`.
4. Em **Environments**, marca **Production** *e* **Preview**.
5. **Save**.

> ⚠️ **A armadilha que já te apanhou duas vezes:** *Key* é o **nome** da variável (`STRIPE_SECRET_KEY`, tudo em maiúsculas); *Value* é a **chave**. Se o Value ficar vazio, a app diz "Os recebimentos ainda não estão configurados".

## Passo 1.4 — Confirmar o modo

1. Na mesma página, edita **`STRIPE_MODE`**.
2. Valor: **`test`**. Ambientes: Production + Preview. **Save**.

**Como sabes que está bem:** `STRIPE_SECRET_KEY` começa por `sk_test_` e `STRIPE_MODE` diz `test`. Os dois têm de concordar — se não concordarem, a app recusa a chave de propósito, para não misturar dinheiro real com testes.

## Passo 1.5 — Criar o webhook de teste

1. **Developers → Webhooks → Add endpoint** (em modo de teste).
2. **Endpoint URL:**
   ```
   https://mimos-lubra.vercel.app/api/webhooks/stripe
   ```
3. **Select events** — marca exatamente estes 6:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.expired`
   - `charge.refunded`
   - `account.updated`
   - `payment_intent.payment_failed`
4. **Add endpoint**.
5. Na página do endpoint, em **Signing secret**, clica **Reveal** e copia o valor — começa por **`whsec_`**.

> Sem este segredo a app não consegue validar a assinatura da Stripe, portanto **rejeita todos os eventos**. Consequência prática: nenhum pagamento é confirmado e o saldo fica sempre a zero.

## Passo 1.6 — Guardar o segredo do webhook

1. Na Vercel: **Add New**.
2. Preenche:

   | Campo | Valor |
   |---|---|
   | Key | `STRIPE_WEBHOOK_SECRET` |
   | Value | `whsec_...` (do passo 1.5) |
   | Environments | Production + Preview |

3. **Save**.

## Passo 1.7 — Avisar para fazer o deploy

**As variáveis só entram em deployments criados depois de as guardares.** Editar uma variável **não** atualiza o site sozinho — este é o passo que se esquece e faz parecer que "não funciona".

Diz **"feito"** e eu:
- confirmo os nomes exatos das variáveis na API da Vercel,
- lanço o deploy de produção,
- confirmo que o site fica `READY`.

Alternativa manual: **Deployments → ⋯ (no deployment de produção) → Redeploy**.

---

# PARTE 2 — Testar o fluxo completo

Só depois de a Parte 1 estar deployada.

## Passo 2.1 — Entrar
1. Abre `https://mimos-lubra.vercel.app/login`.
2. Entra com **eduardamariazacarias@gmail.com**.

## Passo 2.2 — Ativar recebimentos (Stripe Connect)
1. **Dashboard → Definições** (`/dashboard/settings`).
2. A faixa vermelha *"Os recebimentos ainda não estão configurados"* deve ter desaparecido.
3. Em **Conta Stripe Connect**, clica **Ativar recebimentos**.
4. És levado ao onboarding da Stripe. Em modo de teste, usa o botão **"Use test data"** / preenche com dados fictícios (`000-000000`, data futura, etc.).
5. No fim voltas à app. O estado passa de **Pendente** para ativo em alguns segundos (chega pelo evento `account.updated`).

**Se der erro em vez de redirecionar,** tira print do texto exato:
- *"Os recebimentos ainda não estão configurados"* → a chave não chegou ao servidor (falta deploy, ou Value vazio).
- Outro erro → Connect não está ativado, ou a conta já existe com outro estado.

## Passo 2.3 — Criar um produto
1. **Dashboard → Produtos → Criar produto**.
2. Nome, preço (ex.: `5,00` EUR) e descrição.
3. Guardar. A app cria na Stripe o Product, o Price e o Payment Link.

**Como sabes que está bem:** o produto aparece na lista com um link do tipo `https://mimos-lubra.vercel.app/pagar/...` e o link da Stripe.

## Passo 2.4 — Pagar como cliente
1. Copia o link de pagamento do produto.
2. Abre-o **numa janela privada** (para simular um cliente, sem a tua sessão).
3. No checkout da Stripe, paga com o cartão de teste:
   - Número: `4242 4242 4242 4242`
   - Validade: qualquer data futura (ex.: `12/34`)
   - CVC: `123`
   - Nome/email: o que quiseres
4. Confirma o pagamento.

## Passo 2.5 — Verificar que a venda entrou
1. Volta ao **Dashboard → Vendas**.
2. A venda deve aparecer como **paga**, com o valor bruto e a comissão de 10%.
3. Verifica a **Carteira** do vendedor: o valor líquido não está disponível de imediato — fica retido **7 dias** (`HOLD_DAYS`). Isto é intencional, não é um bug.

**Se a venda não aparecer:** o webhook não está a chegar. Vai a **Developers → Webhooks → o teu endpoint** e vê os *Attempts*: procura o código de resposta HTTP.
- `400 Assinatura em falta` / erro de assinatura → o `STRIPE_WEBHOOK_SECRET` está errado ou o deploy não incluiu a variável.
- `500` → ver os logs da função na Vercel.

## Passo 2.6 — Testar um reembolso (opcional)
1. Na Stripe, abre o pagamento do passo 2.4 e faz **Refund**.
2. A app regista um `refund_debit` proporcional ao valor líquido que tinha creditado.

---

# PARTE 3 — Backoffice de admin

A conta `eduardamariazacarias@gmail.com` já tem `role = admin`. Acede a **`https://mimos-lubra.vercel.app/admin`**.

| Secção | Para que serve |
|---|---|
| Visão geral | Métricas gerais da plataforma |
| Clientes | Lista de utilizadores |
| **Saques** | Aprovar/rejeitar pedidos de levantamento |
| Produtos | Todos os produtos da plataforma |
| Vendas | Todas as vendas e estados |
| Configurações | `platform_settings` (comissão, retenção, limites) |
| Auditoria | Registo imutável de ações |

**Se entrares e fores redirecionado para `/dashboard`:** a sessão ainda tem o perfil antigo. Termina sessão e volta a entrar.

## Fluxo de um saque (importante)
1. O vendedor pede um saque no dashboard. O valor fica **retido** (entra `withdrawal_hold`).
2. O admin **aprova** em `/admin/withdrawals`.
3. O admin **paga** — a app cria o `stripe.transfers.create` com *idempotency key* = ID do pedido.
4. Só depois o pedido passa a **pago**.

Nunca pagues fora da app: o livro-razão é a fonte de verdade e um pagamento manual deixa o saldo inconsistente.

---

# PARTE 4 — Passar a live (só quando tiveres empresa num país Stripe)

Não faças isto sem a Opção B da primeira secção. Se a empresa não existir num país suportado, este caminho leva a bloqueio de conta.

1. **Stripe → troca para modo live.**
2. **Connect → Get started** e completa a verificação da plataforma (documentos da empresa, representante legal, banco).
3. **Developers → API keys → Reveal** a chave **live** (`sk_live_`).
4. Na Vercel, atualiza:
   - `STRIPE_SECRET_KEY` = `sk_live_...`
   - `STRIPE_MODE` = `live`
5. **Cria um webhook NOVO em modo live** (o `whsec_` de teste não funciona em live) e atualiza `STRIPE_WEBHOOK_SECRET`.
6. **Deploy novo.**
7. Confirma que a plataforma tem **saldo** na Stripe — os transfers aos vendedores saem desse saldo.
8. Faz **um pagamento real de valor baixo** e um saque completo antes de abrir ao público.

---

# PARTE 5 — Pendentes que não bloqueiam o teste

## Emails (Resend)
Sem estas variáveis a app funciona, mas não envia emails de venda nem alertas ao admin:

```
RESEND_API_KEY=re_...
EMAIL_FROM=Mimos <pagamentos@seudominio.com>
ADMIN_ALERT_EMAIL=eduardamariazacarias@gmail.com
```

O domínio do `EMAIL_FROM` tem de estar verificado no Resend (SPF/DKIM), senão os emails vão para spam ou são rejeitados. Em alternativa, usa o SMTP do Supabase para os emails de autenticação (o plano gratuito tem limite baixo de envios por hora).

## Merge do PR #1
O site em produção está a correr a partir do branch `arena/36d18178-mimos`. O `main` ainda está no commit inicial. Para consolidar, pede-me o merge do PR #1.

## Segurança antes de abrir ao público
- [ ] Rodar a `sk_live_` exposta.
- [ ] `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` marcadas como **Sensitive** na Vercel.
- [ ] Nenhuma chave no Git (o repositório é **público**; só `.env.example`).
- [ ] Confirmação de email ativa e redirect URLs só para domínios controlados.
- [ ] Backups / Point-in-Time Recovery do Supabase ativos.
- [ ] Testar: reembolso parcial e total, saque rejeitado, conta suspensa, recuperação de senha.

---

# Lista de verificação rápida

```
PARTE 1 — Stripe teste
[ ] 1.1 Connect ativado em modo de teste
[ ] 1.2 Chave sk_test_ copiada
[ ] 1.3 STRIPE_SECRET_KEY (Value preenchido, Prod+Preview)
[ ] 1.4 STRIPE_MODE = test
[ ] 1.5 Webhook criado, 6 eventos, whsec_ copiado
[ ] 1.6 STRIPE_WEBHOOK_SECRET guardado
[ ] 1.7 Deploy feito  ← avisar-me

PARTE 2 — Teste real
[ ] 2.1 Login
[ ] 2.2 Conta Stripe Connect criada (estado deixa de ser Pendente)
[ ] 2.3 Produto criado
[ ] 2.4 Pagamento 4242 4242 4242 4242 concluído
[ ] 2.5 Venda aparece em /dashboard/sales com comissão de 10%
[ ] 2.6 Carteira mostra o líquido retido 7 dias

PARTE 3 — Admin
[ ] /admin acessível com a conta certa
[ ] Fluxo de saque revisto (pedido → aprovação → pagamento)
```

---

## Problemas comuns

| Sintoma | Causa | Solução |
|---|---|---|
| "Os recebimentos ainda não estão configurados" | Falta deploy, ou Value da chave vazio | Deploy novo; confirmar o campo Value |
| Variável não aparece na Vercel | Foi criada com nome errado (`Stripe_secret_key`) | O nome tem de ser exatamente `STRIPE_SECRET_KEY` |
| Botão "Ativar recebimentos" dá erro | Connect não ativado | Passo 1.1 |
| Venda paga não aparece | Webhook sem segredo válido | Passos 1.5–1.6 + deploy |
| Estado Connect fica "Pendente" | Evento `account.updated` não chega | Verificar o webhook |
| Saldo disponível a zero | Retenção de 7 dias | Esperar; não é bug |
| Admin redireciona para o dashboard | Sessão antiga | Terminar sessão e entrar de novo |

---

*Documento gerado para o projeto Mimos. Os valores de comissão (10%), retenção (7 dias) e limites de saque são valores por omissão definidos no código e configuráveis em `/admin/settings`.*
