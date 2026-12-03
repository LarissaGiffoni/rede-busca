import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import { z } from 'zod';
import authRoutes from './modules/auth/auth.routes';
import geolocationRoutes from './modules/geolocation/geolocation.routes';
import publicationsRoutes from './modules/publications/publications.routes';
import searchRadiusRoutes from './modules/search-radius/search-radius.routes';

import { createRateLimit } from './config/rate-limit';

function corsOrigins(raw: string, production: boolean): string[] {
  const origins = raw.split(',').map(origin => origin.trim()).filter(Boolean);
  if (!origins.length && !production) {
    return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  }
  if (!origins.length || origins.some((origin) => {
    try {
      const url = new URL(origin);
      return url.hostname.includes('*') || url.origin !== origin || !['https:', 'http:'].includes(url.protocol) ||
        (production && url.protocol !== 'https:');
    } catch {
      return true;
    }
  })) {
    throw new Error('FRONTEND_ORIGINS deve conter origens válidas e usar HTTPS em produção.');
  }
  return origins;
}

export function createApp() {
  z.config(z.locales.ptBR());
  const app = express();
  const production = process.env.NODE_ENV === 'production';
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (!Number.isSafeInteger(proxyHops) || proxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS deve ser um inteiro não negativo.');
  }
  app.set('trust proxy', proxyHops);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'private, no-store',
    });
    next();
  });
  app.use(cors({
    origin: corsOrigins(process.env.FRONTEND_ORIGINS ?? '', production),
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['Retry-After'],
  }));
  app.use('/api', createRateLimit(180, 60_000));
  app.use(express.json());

  app.use('/api/auth', authRoutes);
  app.use('/api/geolocation', geolocationRoutes);
  app.use('/api/publications', publicationsRoutes);
  app.use('/api/search-radius', searchRadiusRoutes);

  // Verifica o processo HTTP sem consultar dependências externas.
  app.get('/health', (_req, res) => {
    res.json({ status: 'OK', message: 'Backend do Rede Busca está rodando!' });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada' });
  });

  const handleError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Corpo JSON inválido' });
      return;
    }
    if (error.type === 'entity.too.large') {
      res.status(413).json({ error: 'Corpo da requisição acima do limite' });
      return;
    }
    console.error('Erro interno ao processar requisição.');
    res.status(500).json({ error: 'Erro interno do servidor' });
  };
  app.use(handleError);

  return app;
}
