/**
 * Switch Global Settings to DeepSeek Preferred Strategy
 * Updates the database to prioritize DeepSeek for cost savings
 */

import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { logger } from '../config/logger';

async function switchToDeepSeek() {
  try {
    await AppDataSource.initialize();
    logger.info('✅ Database connected');

    const settingsRepo = AppDataSource.getRepository(GlobalSettings);

    // Get current settings
    const settings = await settingsRepo.findOne({ where: {} });

    if (!settings) {
      logger.error('❌ No GlobalSettings found. Please run initializeGlobalSettings first.');
      process.exit(1);
    }

    logger.info('🔄 Current Strategy:', {
      strategy: settings.aiModelStrategy,
      hybridConfig: settings.hybridConfig
    });

    // Update to DeepSeek Preferred
    settings.aiModelStrategy = 'deepseek_preferred';
    settings.hybridConfig = {
      ...settings.hybridConfig,
      deepseekForSimpleTasks: true,
      openaiForWebSearch: true, // Keep strict rule: DeepSeek cannot do web search
      openaiForApprovals: true,
      qualityRetryEnabled: true
    };

    await settingsRepo.save(settings);

    logger.info('✅ Successfully switched to DeepSeek Preferred Strategy', {
      newStrategy: settings.aiModelStrategy,
      costSavings: '~95%',
      note: 'Web Search tasks will still use OpenAI automatically'
    });

    await AppDataSource.destroy();
    logger.info('✅ Database connection closed');
  } catch (error) {
    logger.error('❌ Failed to update GlobalSettings', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

switchToDeepSeek();
