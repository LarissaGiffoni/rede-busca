import type { RequestHandler } from 'express';
import {
  publicationIdParamsSchema,
  publicationListQuerySchema,
  validatePublicationCreation,
} from './publications.schema';
import {
  createPublication,
  getPublicationById,
  listMyPublications,
  listPublications,
  PublicationAccessDeniedError,
  PublicationAuthenticationRequiredError,
  PublicationAuthorMissingError,
  PublicationNotFoundError,
} from './publications.service';

function formatValidationDetails(issues: Array<{ path: PropertyKey[]; message: string }>) {
  return issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
}

export const create: RequestHandler = async (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Token de autenticação inválido ou ausente' });
    return;
  }

  const result = validatePublicationCreation(req.body, req.user);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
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

export const list: RequestHandler = async (req, res) => {
  const result = publicationListQuerySchema.safeParse(req.query);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
    });
    return;
  }

  try {
    const payload = await listPublications(result.data, req.user?.id);
    res.status(200).json(payload);
  } catch {
    console.error('Erro interno ao listar publicações.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const listMine: RequestHandler = async (req, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Token de autenticação inválido ou ausente' });
    return;
  }

  const result = publicationListQuerySchema.safeParse(req.query);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
    });
    return;
  }

  try {
    const payload = await listMyPublications(result.data, req.user.id);
    res.status(200).json(payload);
  } catch {
    console.error('Erro interno ao listar publicações do usuário.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const getById: RequestHandler = async (req, res) => {
  const result = publicationIdParamsSchema.safeParse(req.params);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
    });
    return;
  }

  try {
    const payload = await getPublicationById(result.data.id, req.user?.id);
    res.status(200).json(payload);
  } catch (error) {
    if (error instanceof PublicationNotFoundError) {
      res.status(404).json({ error: 'Publicação não encontrada' });
      return;
    }
    if (error instanceof PublicationAuthenticationRequiredError) {
      res.status(401).json({ error: 'Autenticação necessária para acessar esta publicação' });
      return;
    }
    if (error instanceof PublicationAccessDeniedError) {
      res.status(403).json({ error: 'Você não tem permissão para acessar esta publicação' });
      return;
    }
    console.error('Erro interno ao consultar publicação.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};
