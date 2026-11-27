import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const DEFAULT_BINARY_CACHE_DIR = fileURLToPath(
  new URL('../node_modules/.cache/mongodb-memory-server', import.meta.url)
);

let memoryServer = null;
let connectionPromise = null;
let activeDbMode = null;

function isPlaceholderUri(uri) {
  return !uri
    || uri.includes('YOUR_USERNAME')
    || uri.includes('YOUR_PASSWORD')
    || uri.includes('YOUR_CLUSTER');
}

function isAtlasUri(uri) {
  return uri.startsWith('mongodb+srv://') || uri.includes('.mongodb.net');
}

/**
 * Connects Mongoose to either the configured MongoDB URI (e.g. Atlas/local)
 * or a development-only in-memory MongoDB instance when MONGO_URI is unset or
 * still contains template placeholders. Guards against duplicate connections.
 */
export async function connectDB() {
  // Reuse an active connection to prevent duplicate Mongoose/MongoMemoryServer instances.
  if (mongoose.connection.readyState === 1) {
    return {
      connection: mongoose.connection,
      mode: activeDbMode || (memoryServer ? 'in-memory' : 'external'),
      isInMemory: Boolean(memoryServer)
    };
  }

  // Coalesce concurrent startup calls onto the single in-flight connection attempt.
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = (async () => {
    const rawUri = process.env.MONGO_URI?.trim();
    const env = process.env.NODE_ENV || 'development';
    const shouldUseFallback = isPlaceholderUri(rawUri);

    if (shouldUseFallback && env !== 'development') {
      throw new Error(
        `MONGO_URI must be configured when NODE_ENV="${env}". In-memory MongoDB fallback is only allowed in development.`
      );
    }

    let targetUri = rawUri;
    let isInMemory = false;

    if (shouldUseFallback) {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      if (!memoryServer) {
        const binaryOptions = fs.existsSync(DEFAULT_BINARY_CACHE_DIR)
          ? { downloadDir: path.resolve(DEFAULT_BINARY_CACHE_DIR) }
          : undefined;
        memoryServer = await MongoMemoryServer.create({
          instance: { dbName: 'support_ticket_system' },
          ...(binaryOptions ? { binary: binaryOptions } : {})
        });
      }
      targetUri = memoryServer.getUri();
      isInMemory = true;
      activeDbMode = 'in-memory';
    } else {
      activeDbMode = isAtlasUri(targetUri) ? 'atlas' : 'mongodb';
    }

    try {
      const connection = await mongoose.connect(targetUri);
      if (isInMemory) {
        console.log(
          `[DB] Connected to in-memory MongoDB (development fallback): ${connection.connection.host}:${connection.connection.port}`
        );
      } else if (activeDbMode === 'atlas') {
        console.log(`[DB] Connected to MongoDB Atlas: ${connection.connection.host}`);
      } else {
        console.log(`[DB] Connected to MongoDB: ${connection.connection.host}`);
      }

      return {
        connection: connection.connection,
        mode: activeDbMode,
        isInMemory
      };
    } catch (error) {
      if (memoryServer) {
        await memoryServer.stop().catch(() => {});
        memoryServer = null;
      }
      activeDbMode = null;
      throw error;
    }
  })();

  try {
    return await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}

/**
 * Cleanly closes the Mongoose connection and stops any development MongoMemoryServer instance.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  activeDbMode = null;
}
