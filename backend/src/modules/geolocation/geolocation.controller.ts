import type { RequestHandler } from 'express';
import { geocodeRequestSchema, nearbyPlacesRequestSchema } from './geolocation.schema';
import {
  GeolocationCandidateNotFoundError,
  GeolocationConfigurationError,
  GeolocationInvalidProviderResponseError,
  GeolocationLocationExpiredError,
  GeolocationProviderTimeoutError,
  GeolocationProviderUnavailableError,
  GeolocationQueueFullError,
  geolocationService,
} from './geolocation.service';

function formatValidationDetails(issues: Array<{ path: PropertyKey[]; message: string }>) {
  return issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
}

function handleGeolocationError(error: unknown, res: Parameters<RequestHandler>[1]): void {
  if (
    error instanceof GeolocationCandidateNotFoundError ||
    error instanceof GeolocationLocationExpiredError
  ) {
    res.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof GeolocationQueueFullError) {
    res.status(429).json({ error: 'Muitas consultas de geolocalização; tente novamente em instantes' });
    return;
  }
  if (error instanceof GeolocationProviderTimeoutError) {
    res.status(504).json({ error: 'O provedor de geolocalização demorou para responder' });
    return;
  }
  if (error instanceof GeolocationInvalidProviderResponseError) {
    console.error('Resposta inválida recebida de um provedor de geolocalização.');
    res.status(502).json({ error: 'O provedor de geolocalização retornou uma resposta inválida' });
    return;
  }
  if (error instanceof GeolocationProviderUnavailableError) {
    res.status(503).json({ error: 'O serviço de geolocalização está temporariamente indisponível' });
    return;
  }
  if (error instanceof GeolocationConfigurationError) {
    console.error('Configuração do provedor de geolocalização inválida.');
    res.status(500).json({ error: 'O serviço de geolocalização não está configurado corretamente' });
    return;
  }

  console.error('Erro interno no módulo de geolocalização.');
  res.status(500).json({ error: 'Erro interno do servidor' });
}

export const geocode: RequestHandler = async (req, res) => {
  const result = geocodeRequestSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
    });
    return;
  }

  try {
    res.status(200).json(await geolocationService.geocode(result.data));
  } catch (error) {
    handleGeolocationError(error, res);
  }
};

export const nearbyPlaces: RequestHandler = async (req, res) => {
  const result = nearbyPlacesRequestSchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({
      error: 'Dados inválidos',
      details: formatValidationDetails(result.error.issues),
    });
    return;
  }

  try {
    res.status(200).json(await geolocationService.nearbyPlaces(result.data));
  } catch (error) {
    handleGeolocationError(error, res);
  }
};
