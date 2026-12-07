import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import env from './env.js';
import logger from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let memoryServer = null;

/**
 * Connects to MongoDB. With MONGO_URI=memory (development only) a local mongod
 * is started via mongodb-memory-server, persisting to server/.data so your
 * data survives restarts. Returns { uri, isMemory }.
 */
export async function connectDB(uri = env.MONGO_URI) {
  mongoose.set('strictQuery', true);
  let finalUri = uri;
  let isMemory = false;

  if (uri === 'memory') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const dbPath = path.resolve(__dirname, '../../.data/db');
    fs.mkdirSync(dbPath, { recursive: true });
    memoryServer = await MongoMemoryServer.create({
      // First start on Windows (creating WiredTiger files, antivirus scans) can take a while.
      instance: { dbPath, storageEngine: 'wiredTiger', port: 27027, launchTimeout: 90_000 },
    });
    finalUri = memoryServer.getUri('northwear');
    isMemory = true;
    logger.info(`Local development MongoDB running at ${finalUri}`);
  }

  await mongoose.connect(finalUri, { autoIndex: !env.isProd });
  logger.info('MongoDB connected');
  return { uri: finalUri, isMemory };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
