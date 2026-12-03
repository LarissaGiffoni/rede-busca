import { createRateLimit } from '../../config/rate-limit';
import { Router } from 'express';
import { optionalAuthenticate } from '../auth/auth.middleware';
import { geocode, nearbyPlaces } from './geolocation.controller';

const geolocationRoutes = Router();

const limitGeolocation = createRateLimit(30, 60_000, true);
geolocationRoutes.post('/geocode', optionalAuthenticate, limitGeolocation, geocode);
geolocationRoutes.post('/nearby-places', optionalAuthenticate, limitGeolocation, nearbyPlaces);

export default geolocationRoutes;
