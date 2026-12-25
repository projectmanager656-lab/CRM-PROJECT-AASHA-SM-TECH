import { connectDB, isDbConnected, getDbState } from '../config/database.js';
import { createServiceUnavailableError } from '../utils/apiError.js';
import { logger } from '../utils/logger.js';

/**
 * Middleware that ensures MongoDB is connected before routes process requests.
 * Prevents Mongoose buffering timeout (e.g., users.findOne buffering timed out after 10000ms)
 * by verifying the connection state upfront.
 */
export const requireDbConnection = async (req, res, next) => {
  // Always allow health checks through
  if (req.path === '/health' || req.path.endsWith('/health')) {
    return next();
  }

  if (isDbConnected()) {
    return next();
  }

  // Attempt on-demand connection if not connected
  try {
    logger.warn(`Database not ready (state: ${getDbState()}). Attempting connection before processing ${req.method} ${req.originalUrl}...`);
    await connectDB();
    return next();
  } catch (error) {
    logger.error('Database connection unavailable for request', {
      method: req.method,
      url: req.originalUrl,
      error: error.message,
    });

    return next(
      createServiceUnavailableError(
        'Database connection is currently unavailable. Please verify MongoDB Atlas Network Access and database status.'
      )
    );
  }
};

export default requireDbConnection;
