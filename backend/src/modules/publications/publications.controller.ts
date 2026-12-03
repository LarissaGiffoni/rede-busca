import type { RequestHandler } from 'express';
import {
  publicationIdParamsSchema,
  publicationVisibilitySchema,
  publicationReviewSchema,
  publicationListQuerySchema,
  publicationPhotoParamsSchema,
  publicationStatusUpdateSchema,
  validatePublicationCreation,
} from './publications.schema';
import {
  createPublication,
  changePublicationVisibility,
  reviewPublication,
  listReviewQueue,
  getPublicationById,
  getPublicationPhoto,
  updatePublicationStatus,
  PublicationStatusConflictError,
  listMyPublications,
  listPublications,
  PublicationAuthenticationRequiredError,
  PublicationAuthorMissingError,
  PublicationNotFoundError,
} from './publications.service';
import { InvalidPublicationPhotoError, MAX_PHOTO_BYTES, sanitizePublicationPhoto } from './publications.photos';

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
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.some(file => file.size > MAX_PHOTO_BYTES)) {
      res.status(413).json({ error: 'Cada fotografia pode ter até 5 MB.' });
      return;
    }
    if (files.length && !result.data.privateDetails?.responsibilityConfirmed) {
      res.status(400).json({ error: 'Confirme a responsabilidade pelas informações antes de enviar fotografias.' });
      return;
    }
    const photos = [];
    for (const file of files) {
      photos.push(await sanitizePublicationPhoto(file));
    }
    const publication = await createPublication(result.data, photos);
    res.status(201).json({ publication });
  } catch (error) {
    if (error instanceof InvalidPublicationPhotoError) {
      res.status(400).json({ error: error.message, details: [{ field: 'photos', message: error.message }] });
      return;
    }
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
    const payload = await listPublications(result.data);
    res.status(200).json(payload);
  } catch (error) {
    if (error instanceof PublicationNotFoundError) {
      res.status(404).json({ error: 'Demonstração indisponível' });
      return;
    }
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
    console.error('Erro interno ao consultar publicação.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
};

export const changeStatus: RequestHandler = async (req, res) => {
  const params = publicationIdParamsSchema.safeParse(req.params);
  const body = publicationStatusUpdateSchema.safeParse(req.body);
  if (!params.success || !body.success) {
    const issues = [...(params.error?.issues ?? []), ...(body.error?.issues ?? [])];
    res.status(400).json({ error: 'Dados inválidos', details: formatValidationDetails(issues) });
    return;
  }

  try {
    const publication = await updatePublicationStatus(params.data.id, req.user!.id, body.data.status);
    res.json({ publication });
  } catch (error) {
    if (error instanceof PublicationNotFoundError) {
      res.status(404).json({ error: 'Publicação não encontrada' });
    } else if (error instanceof PublicationStatusConflictError) {
      res.status(409).json({ error: error.message });
    } else {
      console.error('Erro interno ao alterar status de publicação.');
      res.status(500).json({ error: 'Erro interno do servidor' });
    }
  }
};

export const getPhoto: RequestHandler = async (req, res) => {
  const params = publicationPhotoParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: 'Dados inválidos', details: formatValidationDetails(params.error.issues) });
    return;
  }

  try {
    const content = await getPublicationPhoto(params.data.id, req.user?.id, params.data.position);
    res.set({
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline; filename="fotografia.webp"',
      'Content-Type': 'image/webp',
    }).end(content);
  } catch (error) {
    if (error instanceof PublicationNotFoundError) {
      res.status(404).json({ error: 'Fotografia não encontrada' });
    } else {
      console.error('Erro interno ao consultar fotografia.');
      res.status(500).json({ error: 'Erro interno do servidor' });
    }
  }
};

function moderationError(error: unknown, res: Parameters<RequestHandler>[1]) {
  if (error instanceof PublicationNotFoundError) {
    res.status(404).json({ error: 'Recurso não encontrado' });
  } else if (error instanceof PublicationStatusConflictError) {
    res.status(409).json({ error: error.message });
  } else {
    console.error('Erro interno ao processar revisão de publicação.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  }
}

export const updateVisibility: RequestHandler = async (req, res) => {
  const params = publicationIdParamsSchema.safeParse(req.params);
  const body = publicationVisibilitySchema.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: 'Dados inválidos', details: formatValidationDetails([
      ...(params.error?.issues ?? []), ...(body.error?.issues ?? []),
    ]) });
    return;
  }
  try {
    await changePublicationVisibility(params.data.id, req.user!.id, body.data.action,
      body.data.action === 'request' && body.data.publishPhotos);
    res.json({ message: body.data.action === 'request' ? 'Solicitação enviada para revisão' : 'Visibilidade pública revogada' });
  } catch (error) {
    moderationError(error, res);
  }
};

export const review: RequestHandler = async (req, res) => {
  const params = publicationIdParamsSchema.safeParse(req.params);
  const body = publicationReviewSchema.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: 'Dados inválidos', details: formatValidationDetails([
      ...(params.error?.issues ?? []), ...(body.error?.issues ?? []),
    ]) });
    return;
  }
  try {
    await reviewPublication(params.data.id, req.user!.id, body.data.requestId, body.data.decision === 'approve');
    res.json({ message: 'Decisão registrada' });
  } catch (error) {
    moderationError(error, res);
  }
};

export const reviewQueue: RequestHandler = async (req, res) => {
  const query = publicationListQuerySchema.pick({ page: true, limit: true, sort: true }).safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: 'Dados inválidos', details: formatValidationDetails(query.error.issues) });
    return;
  }
  try {
    res.json(await listReviewQueue(query.data, req.user!.id));
  } catch (error) {
    moderationError(error, res);
  }
};
