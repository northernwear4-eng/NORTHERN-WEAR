import env from '../../../config/env.js';
import { mockProvider } from './mock.js';
import { fashnProvider } from './fashn.js';

const providers = { mock: mockProvider, fashn: fashnProvider };

/** The provider for new jobs (TRYON_PROVIDER, or fashn when a key is set). */
export const activeProvider = () => providers[env.tryOnProvider] || mockProvider;
export const providerByName = (name) => providers[name];
