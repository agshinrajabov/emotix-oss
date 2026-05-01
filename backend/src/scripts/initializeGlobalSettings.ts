/**
 * Initialize Global Settings
 * Creates the default global settings record if it doesn't exist
 */

import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { logger } from '../config/logger';

async function initializeGlobalSettings() {
  try {
    await AppDataSource.initialize();
    logger.info('✅ Database connected');

    const settingsRepo = AppDataSource.getRepository(GlobalSettings);

    // Check if settings already exist
    const existingSettings = await settingsRepo.findOne({ where: {} });

    if (existingSettings) {
      logger.info('✅ GlobalSettings already exists', {
        id: existingSettings.id,
        aiModelStrategy: existingSettings.aiModelStrategy,
        qualityThreshold: existingSettings.qualityThreshold,
      });
      logger.info('Current hybrid config:', existingSettings.hybridConfig);
    } else {
      // Create default settings
      const defaultSettings = settingsRepo.create({
        aiModelStrategy: 'deepseek_preferred', // Cost-effective default
        qualityThreshold: 7.0,
        hybridConfig: {
          deepseekForSimpleTasks: true,
          openaiForWebSearch: true,
          openaiForApprovals: true,
          qualityRetryEnabled: true,
        },
      });

      await settingsRepo.save(defaultSettings);
      logger.info('✅ GlobalSettings created with defaults', {
        id: defaultSettings.id,
        aiModelStrategy: defaultSettings.aiModelStrategy,
        qualityThreshold: defaultSettings.qualityThreshold,
      });
      logger.info('Hybrid config:', defaultSettings.hybridConfig);
    }

    await AppDataSource.destroy();
    logger.info('✅ Database connection closed');
  } catch (error) {
    logger.error('❌ Failed to initialize GlobalSettings', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

initializeGlobalSettings();

