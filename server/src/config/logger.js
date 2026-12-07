import pino from 'pino';
import env from './env.js';

const level = env.LOG_LEVEL || (env.isTest ? 'silent' : env.isProd ? 'info' : 'debug');

/** Pretty logs in development, JSON in production (for log drains). */
const logger = pino({
  level,
  redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
  ...(env.isProd || env.isTest
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
});

export default logger;
