import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { create } from './publications.controller';

const publicationsRoutes = Router();
publicationsRoutes.post('/', authenticate, create);

export default publicationsRoutes;
