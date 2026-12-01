import { resolve } from 'node:path';
import { LocalPhotoStorage } from '../storage/local-photo-storage';
import type { PhotoStorage } from '../storage/photo-storage';

const directory = resolve(__dirname, '../../.storage/photos');
export const photoStorage: PhotoStorage = new LocalPhotoStorage(directory);
