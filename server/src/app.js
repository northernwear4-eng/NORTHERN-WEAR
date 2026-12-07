import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import hpp from 'hpp';
import pinoHttp from 'pino-http';
import env from './config/env.js';
import logger from './config/logger.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFound } from './middleware/error.js';
import routes from './routes/index.js';
import { readGuest } from './middleware/guest.js';
import { asyncHandler } from './utils/asyncHandler.js';
import { paystackWebhook } from './controllers/checkout.controller.js';
import { mountSeoRoot } from './routes/site.js';

/** Builds the Express app (kept separate from listen() so tests can import it). */
export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // behind Render/Railway/Vercel proxies
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: { 'default-src': ["'none'"], 'frame-ancestors': ["'none'"] },
      },
      // When the site lives on another host, its pages must be able to show pictures this API serves.
      crossOriginResourcePolicy: { policy: env.crossSite ? 'cross-origin' : 'same-site' },
    })
  );
  const allowedOrigin = (origin) => env.corsOrigins.includes(origin) || origin === env.apiOrigin;
  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin and server-to-server requests have no Origin header.
        if (!origin || allowedOrigin(origin)) return cb(null, true);
        cb(null, false);
      },
      credentials: true,
    })
  );
  // SameSite=None cookies travel with requests from any website, so a change (anything but a read)
  // coming from a site we don't know is refused outright, not just left unreadable.
  if (env.COOKIE_SAMESITE === 'none') {
    app.use((req, res, next) => {
      const origin = req.get('origin');
      if (!origin || ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || allowedOrigin(origin)) return next();
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN_ORIGIN', message: 'This request came from a site we don’t recognise.' } });
    });
  }

  if (!env.isTest) app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url.endsWith('/health') } }));

  // Paystack signs the exact bytes it sends, so its webhook gets the raw body
  // and mounts above the JSON parser. Nothing is read before the signature checks out.
  app.post('/api/v1/webhooks/paystack', express.raw({ type: '*/*', limit: '256kb' }), asyncHandler(paystackWebhook));

  // Try-on webhooks (FASHN) are unsigned JSON: we only read the id and re-check with the provider.
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use(readGuest);
  app.use(mongoSanitize());
  app.use(hpp());

  mountSeoRoot(app);
  app.use('/api/v1', apiLimiter, routes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
