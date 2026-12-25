// MongoDB Database Connection Configuration
import dns from 'dns';
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { config } from './environment.js';

// Configure DNS servers for reliable SRV resolution on Windows
try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch (_err) {}

/**
 * Mask credentials in MongoDB connection string
 * Never logs raw username or password
 */
export const maskMongoUri = (uri) => {
  if (!uri) return 'undefined';
  try {
    return uri.replace(/\/\/[^:]+:[^@]+@/, '//***:***@');
  } catch {
    return '***masked-uri***';
  }
};

/**
 * Returns true if mongoose connection is currently ready/connected
 */
export const isDbConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Get human-readable connection state
 */
export const getDbState = () => {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
};

/**
 * Get masked connection metadata for diagnostics and health checks
 */
export const getMaskedDbInfo = () => {
  const isReady = mongoose.connection.readyState === 1;
  return {
    state: getDbState(),
    readyState: mongoose.connection.readyState,
    databaseName: isReady ? mongoose.connection.name : (config.mongodbUri?.split('/')?.pop()?.split('?')?.[0] || 'unknown'),
    clusterHost: isReady ? mongoose.connection.host : 'unavailable',
    maskedTarget: maskMongoUri(config.mongodbUri),
  };
};

// Mongoose connection lifecycle listeners
mongoose.connection.on('connected', () => {
  logger.info(`MongoDB connection established: host=${mongoose.connection.host}, database=${mongoose.connection.name}`);
});

mongoose.connection.on('error', (err) => {
  logger.error(`MongoDB connection error: ${err.message}`);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB connection lost / disconnected');
});

mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB connection re-established');
});

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const maskedUri = maskMongoUri(config.mongodbUri);
  logger.info(`Attempting to connect to MongoDB (${maskedUri})...`);

  try {
    const connection = await mongoose.connect(config.mongodbUri, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });

    logger.info(
      `MongoDB connected successfully: host=${connection.connection.host}, database=${connection.connection.name}`
    );

    return connection;
  } catch (error) {
    logger.error(`MongoDB connection failed: ${error.message} [Target: ${maskedUri}]`);
    throw error;
  }
};

const disconnectDB = async () => {
  try {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected successfully');
  } catch (error) {
    logger.error(`Error disconnecting from MongoDB: ${error.message}`);
    throw error;
  }
};

export { connectDB, disconnectDB };
