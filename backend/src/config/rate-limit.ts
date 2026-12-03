import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

export function createRateLimit(limit: number, windowMs: number, perUser = false) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Limite de solicitações atingido. Tente novamente em instantes.' },
    ...(perUser && {
      keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
  });
}
