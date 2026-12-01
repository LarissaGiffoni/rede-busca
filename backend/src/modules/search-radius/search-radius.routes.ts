import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { calculate } from './search-radius.controller';

const searchRadiusRoutes = Router();

searchRadiusRoutes.post('/calculate', authenticate, calculate);

export default searchRadiusRoutes;
