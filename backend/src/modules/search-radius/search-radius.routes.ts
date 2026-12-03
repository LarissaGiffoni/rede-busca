import { Router } from 'express';
import { createRateLimit } from '../../config/rate-limit';
import { optionalAuthenticate } from '../auth/auth.middleware';
import { calculate } from './search-radius.controller';

const searchRadiusRoutes = Router();

searchRadiusRoutes.post('/calculate', optionalAuthenticate, createRateLimit(30, 60_000), calculate);

export default searchRadiusRoutes;
