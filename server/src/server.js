import dns from 'dns';

dns.setServers(['8.8.8.8', '1.1.1.1']);

// Server Entry Point
import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/database.js';
import { config } from './config/environment.js';
import { logger } from './utils/logger.js';

const startServer = async () => {
  try {
    logger.info(`Starting server in ${config.nodeEnv} mode`);

    // Connect to MongoDB before accepting requests
    try {
      await connectDB();
      logger.info('MongoDB initial connection established successfully');
    } catch (dbError) {
      logger.warn(
        'MongoDB initial connection failed during startup. Server will start with degraded mode and retry in background.',
        { error: dbError.message }
      );

      // Periodically attempt reconnection in the background every 15 seconds
      const retryInterval = setInterval(async () => {
        try {
          await connectDB();
          logger.info('MongoDB background reconnection successful!');
          clearInterval(retryInterval);
        } catch (retryErr) {
          logger.debug('MongoDB background reconnection attempt failed', { error: retryErr.message });
        }
      }, 15000);
      retryInterval.unref();
    }


    // Start HTTP server
    const server = app.listen(config.port, () => {
      logger.info(`Server is running on http://localhost:${config.port}`);
      logger.info(`API base URL: http://localhost:${config.port}${config.apiPrefix}`);
      logger.info(`Health check: http://localhost:${config.port}${config.apiPrefix}/health`);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        logger.error(`Port ${config.port} is already in use (EADDRINUSE). Please terminate the existing process or set a different PORT.`);
      } else {
        logger.error('Server error:', { error: err.message });
      }
      process.exit(1);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM signal received: closing HTTP server');
      server.close(() => {
        logger.info('HTTP server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT signal received: closing HTTP server');
      server.close(() => {
        logger.info('HTTP server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    logger.error('Failed to start server', { error: error.message });
    process.exit(1);
  }
};

startServer();
