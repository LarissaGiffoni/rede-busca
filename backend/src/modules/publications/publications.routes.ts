import { createRateLimit } from '../../config/rate-limit';
import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../auth/auth.middleware';
import { changeStatus, create, getById, getPhoto, list, listMine, review, reviewQueue, updateVisibility } from './publications.controller';

import { readPublicationUpload } from './publications.photos';

const publicationsRoutes = Router();

publicationsRoutes.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
publicationsRoutes.post('/', authenticate, createRateLimit(15, 60_000, true), readPublicationUpload, create);
publicationsRoutes.patch('/:id/status', authenticate, changeStatus);
publicationsRoutes.get('/:id/photos/:position', optionalAuthenticate, getPhoto);
publicationsRoutes.get('/', optionalAuthenticate, list);
publicationsRoutes.get('/mine', authenticate, listMine);
publicationsRoutes.get('/review-queue', authenticate, reviewQueue);
publicationsRoutes.patch('/:id/visibility', authenticate, updateVisibility);
publicationsRoutes.patch('/:id/review', authenticate, review);
publicationsRoutes.get('/:id', optionalAuthenticate, getById);

export default publicationsRoutes;
