import env from '../../config/env.js';
import { localStorage } from './local.js';
import { cloudinaryStorage } from './cloudinary.js';

/** The active storage backend: Cloudinary when configured, local disk otherwise. */
export const storage = env.cloudinaryEnabled ? cloudinaryStorage : localStorage;
export { localStorage };

/** Is this a URL we serve ourselves (relative /api/v1/...)? */
export const isLocalUrl = (url = '') => url.startsWith('/api/v1/');
