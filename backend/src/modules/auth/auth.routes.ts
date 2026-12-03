import { createRateLimit } from '../../config/rate-limit';
import { Router } from 'express';
import { login, me, register } from './auth.controller';
import { authenticate } from './auth.middleware';

const authRoutes = Router();

authRoutes.post('/register', createRateLimit(10, 15 * 60_000), register);
authRoutes.post('/login', createRateLimit(25, 15 * 60_000), login);
authRoutes.get('/me', authenticate, me);

export default authRoutes;
