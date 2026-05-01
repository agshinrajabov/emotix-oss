import { AppDataSource } from '../config/database';
import { GlobalSettings } from '../models/GlobalSettings';
import { Agent } from '../models/Agent';
import { logger } from '../config/logger';
import { AgentNameService } from '../services/AgentNameService';

/**
 * 🔄 Sync Environment Variables to GlobalSettings
 * 
 * This script runs on backend startup to ensure GlobalSettings
 * is in sync with environment variables (especially DeepSeek API key)
 * 
 * Production-ready: Idempotent, safe to run multiple times
 */
export async function syncGlobalSettings(): Promise<void> {
  try {
    // Initialize database if not already initialized
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }

    const settingsRepo = AppDataSource.getRepository(GlobalSettings);
    let settings = await settingsRepo.findOne({ where: {} });

    // Create default settings if none exist
    if (!settings) {
      logger.info('📝 Creating default GlobalSettings...');
      settings = settingsRepo.create({
        aiModelStrategy: 'hybrid',
        qualityThreshold: 7.0,
        hybridConfig: {
          deepseekForSimpleTasks: true,
          openaiForWebSearch: true,
          openaiForApprovals: true,
          qualityRetryEnabled: true,
        },
        deepseekApiKey: process.env.DEEPSEEK_API_KEY || null,
        deepseekApiEndpoint: 'https://api.deepseek.com/v1',
        enableCostTracking: true,
        enableQualityMonitoring: true,
      });
      await settingsRepo.save(settings);
      logger.info('✅ Default GlobalSettings created');
    } else {
      // Update DeepSeek API key if env variable is set and different
      let needsUpdate = false;

      if (process.env.DEEPSEEK_API_KEY && settings.deepseekApiKey !== process.env.DEEPSEEK_API_KEY) {
        settings.deepseekApiKey = process.env.DEEPSEEK_API_KEY;
        needsUpdate = true;
        logger.info('🔄 Syncing DeepSeek API key from environment to database');
      }

      // Update endpoint if needed
      const defaultEndpoint = 'https://api.deepseek.com/v1';
      if (!settings.deepseekApiEndpoint || settings.deepseekApiEndpoint !== defaultEndpoint) {
        settings.deepseekApiEndpoint = defaultEndpoint;
        needsUpdate = true;
      }

      if (needsUpdate) {
        await settingsRepo.save(settings);
        logger.info('✅ GlobalSettings synced with environment variables');
      } else {
        logger.info('✅ GlobalSettings already in sync');
      }
    }

    // Verify camelCase columns are accessible (may be missing if migration hasn't run)
    try {
      const raw = await AppDataSource.query(
        `SELECT "featureToggles", "creditPricing", "maxAgentsPerMessage" FROM global_settings LIMIT 1`
      );
      logger.info('✅ GlobalSettings camelCase columns verified', {
        featureToggles: raw[0]?.featureToggles != null,
        creditPricing: raw[0]?.creditPricing != null,
        maxAgentsPerMessage: raw[0]?.maxAgentsPerMessage ?? 5,
      });
    } catch (colErr) {
      logger.warn('⚠️ GlobalSettings camelCase columns missing — run migration 1772600000000-AddGlobalSettingsColumns', {
        error: colErr instanceof Error ? colErr.message : String(colErr),
      });
    }

    // Log current strategy
    logger.info('🎯 AI Model Strategy:', {
      strategy: settings.aiModelStrategy,
      deepseekConfigured: !!settings.deepseekApiKey,
      hybridConfig: settings.hybridConfig,
    });

    // 💰 COST OPTIMIZATION: Enforce cost-effective agent models
    await enforceAgentModels();

    // 🏷️ FIX: Repair broken agent names (legacy bug: split only on spaces, not underscores)
    await repairBrokenAgentNames();

  } catch (error) {
    logger.error('❌ Failed to sync GlobalSettings', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
    });
    // Don't throw - server should still start even if sync fails
  }
}

/**
 * 💰 Enforce Cost-Effective Agent Models
 * 
 * Automatically updates all agents using expensive models (gpt-4-turbo, gpt-4)
 * to use gpt-4o-mini instead, which is 60x cheaper.
 * 
 * This runs on every startup to catch any old/migrated agents.
 */
async function enforceAgentModels(): Promise<void> {
  const CHEAP_MODEL = 'gpt-4o-mini';
  const EXPENSIVE_MODELS = ['gpt-4-turbo', 'gpt-4', 'gpt-4-turbo-preview'];
  
  try {
    const agentRepo = AppDataSource.getRepository(Agent);
    
    // Find agents with expensive models
    const expensiveAgents = await agentRepo
      .createQueryBuilder('agent')
      .where('agent.llmModel IN (:...models)', { models: EXPENSIVE_MODELS })
      .getMany();
    
    if (expensiveAgents.length === 0) {
      logger.info('✅ All agents using cost-effective models');
      return;
    }
    
    logger.info(`💰 Found ${expensiveAgents.length} agents with expensive models, updating...`);
    
    for (const agent of expensiveAgents) {
      const oldModel = agent.llmModel;
      agent.llmModel = CHEAP_MODEL;
      await agentRepo.save(agent);
      logger.info(`   ✅ ${agent.name}: ${oldModel} → ${CHEAP_MODEL}`);
    }
    
    logger.info(`💰 Updated ${expensiveAgents.length} agents to ${CHEAP_MODEL} (60x cheaper)`);

  } catch (error) {
    logger.error('❌ Failed to enforce agent models', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Don't throw - server should still start
  }
}

/**
 * 🏷️ Repair Broken Agent Names
 *
 * Legacy bug: AgentNameService.formatAgentName() split only on spaces,
 * but roles are snake_case (e.g., "ux_researcher"). This caused names like
 * "Alya (ux_)" instead of "Alya (UR)".
 *
 * This runs on startup and re-formats any agent whose name contains a
 * lowercase abbreviation or underscore in the parenthetical.
 */
async function repairBrokenAgentNames(): Promise<void> {
  try {
    const agentRepo = AppDataSource.getRepository(Agent);
    const allAgents = await agentRepo.find();

    // Detect broken names: abbreviation contains lowercase or underscore
    const brokenPattern = /\(([^)]*[a-z_][^)]*)\)$/;
    const broken = allAgents.filter(a => brokenPattern.test(a.name));

    if (broken.length === 0) {
      logger.info('✅ All agent names correctly formatted');
      return;
    }

    logger.info(`🏷️ Found ${broken.length} agents with broken name format, repairing...`);

    for (const agent of broken) {
      const firstName = AgentNameService.extractFirstName(agent.name);
      const newName = AgentNameService.formatAgentName(firstName, agent.role);
      if (newName !== agent.name) {
        const oldName = agent.name;
        agent.name = newName;
        await agentRepo.save(agent);
        logger.info(`   🏷️ ${oldName} → ${newName}`);
      }
    }

    logger.info(`🏷️ Repaired ${broken.length} agent names`);
  } catch (error) {
    logger.error('❌ Failed to repair agent names', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    // Don't throw - server should still start
  }
}

