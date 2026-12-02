import { z } from 'zod';

const clean = (max: number) => z.string().trim().max(max).transform((value) =>
  value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
);

export const emailSchema = z.string().trim().email('Email inválido.').max(254).toLowerCase();
export const passwordSchema = z.string().min(10, 'A senha deve ter pelo menos 10 caracteres.').max(128)
  .regex(/[a-z]/, 'Inclua uma letra minúscula.')
  .regex(/[A-Z]/, 'Inclua uma letra maiúscula.')
  .regex(/[0-9]/, 'Inclua um número.');

export const registerSchema = z.object({
  fullName: clean(120).pipe(z.string().min(2, 'Indique o seu nome.')),
  email: emailSchema,
  password: passwordSchema,
  acceptedTerms: z.literal(true, { errorMap: () => ({ message: 'Aceite os Termos de Uso.' }) })
});

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({
  password: passwordSchema,
  confirmation: z.string()
}).refine((value) => value.password === value.confirmation, {
  message: 'As senhas não coincidem.', path: ['confirmation']
});

export const productSchema = z.object({
  name: clean(120).pipe(z.string().min(2, 'O nome é obrigatório.')),
  description: clean(2000).optional().default(''),
  amount: z.number().int('Use cêntimos inteiros.').min(50, 'O preço mínimo é 0,50.').max(100_000_000),
  currency: z.enum(['eur', 'usd', 'gbp', 'brl', 'mzn']),
  imageUrl: z.string().url().max(2000).nullable().optional()
});

export const productUpdateSchema = productSchema.extend({ id: z.string().uuid() });
export const productToggleSchema = z.object({ id: z.string().uuid(), active: z.boolean() });

export const profileSchema = z.object({
  fullName: clean(120).pipe(z.string().min(2)),
  phone: clean(30).optional().default(''),
  country: clean(2).pipe(z.string().regex(/^[A-Za-z]{2}$/)).transform((v) => v.toUpperCase()),
  storeName: clean(120).optional().default(''),
  notificationSales: z.boolean(),
  notificationWithdrawals: z.boolean()
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  password: passwordSchema,
  confirmation: z.string()
}).refine((value) => value.password === value.confirmation, {
  message: 'As senhas não coincidem.', path: ['confirmation']
});

export const withdrawalSchema = z.object({
  amount: z.number().int().positive(),
  currency: z.enum(['eur', 'usd', 'gbp', 'brl', 'mzn'])
});

export const withdrawalReviewSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  reason: clean(500).optional().default(''),
  confirmation: z.literal('CONFIRMAR')
}).refine((value) => value.action === 'approve' || value.reason.length >= 3, {
  message: 'Indique o motivo da rejeição.', path: ['reason']
});

export const settingsSchema = z.object({
  commissionPercent: z.number().min(0).max(50),
  holdDays: z.number().int().min(0).max(365),
  minWithdrawal: z.number().int().min(100),
  maxWithdrawal: z.number().int().min(100),
  maxDailyWithdrawals: z.number().int().min(1).max(100),
  metaVolume: z.number().int().min(1000),
  adminWithdrawalAlert: z.number().int().min(0)
}).refine((value) => value.maxWithdrawal >= value.minWithdrawal, {
  message: 'O máximo deve ser superior ao mínimo.', path: ['maxWithdrawal']
});

export const salesFilterSchema = z.object({
  period: z.enum(['7d', '30d', '90d', '12m', 'custom']).default('30d'),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  productId: z.string().uuid().optional(),
  status: z.enum(['all', 'paid', 'pending', 'expired', 'failed', 'partially_refunded', 'refunded']).default('all'),
  search: clean(254).optional().default(''),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(10),
  sort: z.enum(['created_at', 'amount', 'customer_email']).default('created_at'),
  direction: z.enum(['asc', 'desc']).default('desc')
});