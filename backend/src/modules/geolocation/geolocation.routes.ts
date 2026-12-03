import { Router } from 'express';
import { authenticate } from '../auth/auth.middleware';
import { geocode, nearbyPlaces } from './geolocation.controller';

const geolocationRoutes = Router();

geolocationRoutes.post('/geocode', authenticate, geocode);
geolocationRoutes.post('/nearby-places', authenticate, nearbyPlaces);

export default geolocationRoutes;
