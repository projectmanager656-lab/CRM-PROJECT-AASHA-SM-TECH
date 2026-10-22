/**
 * MongoDB Seed/Bootstrap Script
 * Creates default Super Admin account on server startup
 */

import mongoose from 'mongoose';
import { config } from '../src/config/environment.js';
import SuperAdmin from '../src/models/SuperAdmin.js';
import { logger } from '../src/utils/logger.js';

const seedDatabase = async (shouldDisconnect = false) => {
  try {
    logger.info('Starting database seed/bootstrap...');

    // Check if already connected
    const needsConnection = mongoose.connection.readyState === 0;
    
    if (needsConnection) {
      logger.info('Connecting to MongoDB...');
      await mongoose.connect(config.mongodbUri, {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });
      logger.info(`Connected to MongoDB: ${config.mongodbUri}`);
    }

    // Check if Super Admin exists
    const existingSuperAdmin = await SuperAdmin.findOne({
      email: config.superAdminEmail.toLowerCase(),
    });

    if (existingSuperAdmin) {
      logger.info(`Super Admin account already exists: ${config.superAdminEmail}`);
      logger.info('Skipping Super Admin creation');
    } else {
      // Create Super Admin
      logger.info(`Creating Super Admin account: ${config.superAdminEmail}`);

      const superAdmin = new SuperAdmin({
        email: config.superAdminEmail.toLowerCase(),
        password: config.superAdminPassword,
        firstName: config.superAdminFirstName,
        lastName: config.superAdminLastName,
        role: 'super_admin',
        isActive: true,
      });

      await superAdmin.save();
      logger.info('✓ Super Admin created successfully');
      logger.info(`  Email: ${superAdmin.email}`);
      logger.info(`  Name: ${superAdmin.firstName} ${superAdmin.lastName}`);
      logger.info(`  Role: ${superAdmin.role}`);
      logger.info(`  Active: ${superAdmin.isActive}`);
    }

    logger.info('Database seed/bootstrap completed successfully');
  } catch (error) {
    logger.error('Database seed/bootstrap failed:', error);
    throw error;
  } finally {
    // Only disconnect if explicitly requested (for standalone seed runs)
    if (shouldDisconnect && mongoose.connection.readyState === 1) {
      try {
        await mongoose.disconnect();
        logger.info('Disconnected from MongoDB');
      } catch (disconnectError) {
        logger.error('Failed to disconnect from MongoDB:', disconnectError);
      }
    }
  }
};

// Run seed if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase(true)
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Seed failed:', error);
      process.exit(1);
    });
}

export default seedDatabase;
