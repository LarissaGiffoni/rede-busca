import { createRateLimit } from '../../config/rate-limit';
import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { geocode, nearbyPlaces } from './geolocation.controller';

const geolocationRoutes = Router();

const limitGeolocation = createRateLimit(30, 60_000, true);
geolocationRoutes.post('/geocode', authenticate, limitGeolocation, geocode);
geolocationRoutes.post('/nearby-places', authenticate, limitGeolocation, nearbyPlaces);

export default geolocationRoutes;
