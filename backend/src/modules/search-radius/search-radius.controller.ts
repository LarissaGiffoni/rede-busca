import type { RequestHandler } from 'express';
import { calculateSearchRadiusSchema } from './search-radius.schema';
import { calculateSearchRadius, FutureLastContactError } from './search-radius.service';

export const calculate: RequestHandler = (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Token de autenticação inválido ou ausente' });
    return;
  }

  const result = calculateSearchRadiusSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: result.error.issues.map(({ path, message }) => ({
        field: path.join('.'),
        message,
      })),
    });
    return;
  }

  try {
    const estimate = calculateSearchRadius(result.data);
    res.status(200).json({ estimate });
  } catch (error) {
    if (error instanceof FutureLastContactError) {
      res.status(400).json({
        error: 'Dados inválidos',
        details: [{ field: error.field, message: error.message }],
      });
      return;
    }

    console.error('Erro interno ao calcular raio demonstrativo.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
