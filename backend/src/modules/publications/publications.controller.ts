import type { RequestHandler } from 'express';
import { validatePublicationCreation } from './publications.schema';
import { createPublication, PublicationAuthorMissingError } from './publications.service';

export const create: RequestHandler = async (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Token de autenticação inválido ou ausente' });
    return;
  }

  const result = validatePublicationCreation(req.body, req.user);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    });
    return;
  }

  try {
    const publication = await createPublication(result.data);
    res.status(201).json({ publication });
  } catch (error) {
    if (error instanceof PublicationAuthorMissingError) {
      res.status(401).json({ error: 'Token de autenticação inválido ou expirado' });
      return;
    }
    console.error('Erro interno ao criar publicação.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
