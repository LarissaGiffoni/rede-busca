import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../auth/auth.middleware';
import { create, getById, list, listMine } from './publications.controller';

const publicationsRoutes = Router();

publicationsRoutes.post('/', authenticate, create);
publicationsRoutes.get('/', optionalAuthenticate, list);
publicationsRoutes.get('/mine', authenticate, listMine);
publicationsRoutes.get('/:id', optionalAuthenticate, getById);

export default publicationsRoutes;
