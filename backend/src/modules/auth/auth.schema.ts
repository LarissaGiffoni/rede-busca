import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('E-mail inválido'));

const passwordSchema = z.string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres')
  .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, {
    message: 'A senha não pode exceder 72 bytes',
  });

export const registerSchema = z.strictObject({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
