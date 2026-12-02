# Checklist de segurança antes de produção

## Segredos e ambientes

- [ ] `.env*` com valores reais está fora do Git e os segredos antigos foram rodados se alguma vez foram expostos.
- [ ] `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` e `RESEND_API_KEY` existem apenas em variáveis de servidor.
- [ ] Nenhuma chave privada aparece em código browser, source maps, logs de cliente ou variáveis `NEXT_PUBLIC_*`.
- [ ] `STRIPE_MODE=test` usa `sk_test_`; `STRIPE_MODE=live` usa `sk_live_`. Webhooks test/live não estão misturados.
- [ ] O domínio final tem HTTPS e os headers CSP, HSTS, X-Frame-Options, X-Content-Type-Options e Referrer-Policy foram inspecionados.

## Supabase e controlo de acesso

- [ ] A migration foi aplicada uma vez, sem erros, e revistas as policies no projeto de produção.
- [ ] RLS está ativa em `profiles`, `products`, `sales`, `stripe_events`, `ledger`, `withdrawal_requests`, `audit_log`, `platform_settings` e `rate_limits`.
- [ ] Confirmação de email é obrigatória; MFA pode ser ativado para administradores no Supabase.
- [ ] O primeiro admin foi definido por SQL direto. A UI e os grants de colunas não permitem alterar `role`, `status` ou flags Stripe.
- [ ] Site URL e Redirect URLs incluem apenas origens controladas.
- [ ] Storage aceita apenas JPEG/PNG/WebP até 5 MB e valida assinatura/MIME no servidor.
- [ ] Backups automáticos/PITR foram ativados e um restauro foi testado.

## Stripe e webhooks

- [ ] Connect Express está ativo e as contas de teste concluíram `charges_enabled` e `payouts_enabled`.
- [ ] O endpoint de produção recebe exatamente os eventos documentados e usa o `whsec_` desse endpoint.
- [ ] Eventos duplicados foram testados; `stripe_events.id` é a chave primária de idempotência.
- [ ] Os Payment Links não contêm `transfer_data.destination` nem `application_fee_amount`.
- [ ] Falhas temporárias devolvem 5xx para retry; erros permanentes estão monitorizados.
- [ ] A conta da plataforma tem saldo para transfers e alertas de saldo baixo.
- [ ] Foram testados pagamento, expiração, falha, reembolso total, reembolso parcial e eventos fora de ordem.

## Dinheiro, saques e administração

- [ ] Saldo disponível, retenção e valores devidos foram reconciliados com o ledger e com a Stripe.
- [ ] `create_withdrawal_request` usa `SELECT … FOR UPDATE`, valida saldo dentro da transação, limita um pedido pendente/dia e lê mínimo/máximo/limite diário de `platform_settings` (ignora argumentos do cliente).
- [ ] Aprovação usa o estado intermédio `approved`; uma repetição reutiliza a idempotency key do pedido.
- [ ] Rejeição/cancelamento devolve o hold; `withdrawal_paid` tem valor zero para não debitar duas vezes.
- [ ] A confirmação textual antes de aprovar saques está ativa e os alertas de saques elevados chegam ao admin.
- [ ] A conta Connect só é associada pelo servidor (`link_stripe_account_for_user`); o browser nunca escolhe `acct_…`.
- [ ] Cookies de sessão são `httpOnly`/`secure` em produção e o token Realtime não é persistido no browser.
- [ ] Todas as ações administrativas geram `audit_log`; tentativas de UPDATE/DELETE no ledger/auditoria falham.
- [ ] Um utilizador comum recebe redirect/403 em páginas e handlers `/admin`.
- [ ] Contas suspensas não conseguem criar produtos, links, uploads ou saques.

## Aplicação e operação

- [ ] `npm test`, `npm run typecheck`, `npm run lint` e `npm run build` passam na versão a publicar.
- [ ] Rate limits de auth, criação de links, uploads e saques foram testados atrás do proxy da Vercel.
- [ ] Logs do servidor não contêm senhas, tokens, dados de cartão ou corpos completos de webhooks.
- [ ] Existe monitorização de erros 5xx, falhas de email, falhas de transfer e crescimento anormal de `rate_limits`.
- [ ] Um pagamento real de baixo valor, respetivo reembolso e um saque completo foram validados antes do lançamento.
- [ ] Os termos, privacidade e dados de contacto foram revistos para a entidade legal real.

## Resposta a incidentes

1. Suspenda novas aprovações de saque e, se necessário, contas afetadas.
2. Rode imediatamente chaves Supabase/Stripe/Resend expostas.
3. Preserve logs, `stripe_events`, `ledger` e `audit_log`; não apague lançamentos para “corrigir” saldos.
4. Reconcilie cada PaymentIntent/Transfer na Stripe com a venda/saque interno.
5. Use `adjustment` para correções contabilísticas devidamente autorizadas e documentadas.
6. Comunique utilizadores/autoridades dentro dos prazos legais aplicáveis.
