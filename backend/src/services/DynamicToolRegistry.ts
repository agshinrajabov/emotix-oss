import { Integration } from '../models/Integration';
import { AppDataSource } from '../config/database';
import { PluginRegistry } from '../plugins';
import { logger } from '../config/logger';

/**
 * Dynamic Tool Registry
 * Manages integration plugins and their tools per workspace
 * Completely dynamic - no hardcoded integrations
 */
export class DynamicToolRegistry {
  private workspaceTools: Map<string, any[]> = new Map();
  private workspacePlugins: Map<string, Map<string, any>> = new Map();

  /**
   * Load all tools for a workspace based on enabled integrations
   */
  async loadWorkspaceTools(workspaceId: string): Promise<any[]> {
    // Check cache first
    if (this.workspaceTools.has(workspaceId)) {
      return this.workspaceTools.get(workspaceId)!;
    }

    logger.info('Loading workspace tools', { workspaceId });

    const integrationRepo = AppDataSource.getRepository(Integration);
    const integrations = await integrationRepo.find({
      where: {
        workspaceId,
        isActive: true,
      },
    });

    const tools: any[] = [];
    const plugins = new Map<string, any>();

    for (const integration of integrations) {
      try {
        // 🛡️ PRODUCTION FIX: Check if plugin exists before creating
        if (!PluginRegistry.hasPlugin(integration.type)) {
          logger.warn('Plugin not found in registry', {
            workspaceId,
            type: integration.type,
          });
          continue;
        }

        // 🛡️ PRODUCTION FIX: Create temporary instance to validate config before full initialization
        // This prevents errors from being thrown during initialize()
        const PluginClass = (PluginRegistry as any).plugins.get(integration.type);
        if (!PluginClass) {
          continue;
        }

        const tempPlugin = new PluginClass();
        if (!tempPlugin.validateConfig(integration.config || {})) {
          logger.warn('Invalid configuration for plugin - skipping', {
            workspaceId,
            type: integration.type,
            note: 'Plugin configuration is invalid. Check integration settings.',
          });
          continue; // Skip this plugin instead of throwing error
        }

        // Now create and initialize the plugin properly
        const plugin = await PluginRegistry.create(integration);
        const pluginTools = plugin.getTools();
        
        tools.push(...pluginTools);
        plugins.set(integration.type, plugin);
        
        logger.info('Plugin loaded', {
          workspaceId,
          type: integration.type,
          toolCount: pluginTools.length,
        });
      } catch (error) {
        logger.error('Failed to load plugin', {
          workspaceId,
          type: integration.type,
          error: error instanceof Error ? error.message : 'Unknown error',
          note: 'Plugin will be skipped, workspace tools will still load',
        });
        // Continue loading other plugins - don't fail entire workspace tool loading
      }
    }

    // Cache results
    this.workspaceTools.set(workspaceId, tools);
    this.workspacePlugins.set(workspaceId, plugins);

    logger.info('Workspace tools loaded', {
      workspaceId,
      totalTools: tools.length,
      pluginCount: plugins.size,
    });

    return tools;
  }

  /**
   * Get tools for a workspace (alias for loadWorkspaceTools)
   */
  async getToolsForWorkspace(workspaceId: string): Promise<any[]> {
    return this.loadWorkspaceTools(workspaceId);
  }

  /**
   * Get specific plugin for a workspace
   */
  getPlugin(workspaceId: string, pluginType: string): any | undefined {
    const plugins = this.workspacePlugins.get(workspaceId);
    return plugins?.get(pluginType);
  }

  /**
   * Invalidate cache when integrations change
   */
  invalidateWorkspace(workspaceId: string): void {
    this.workspaceTools.delete(workspaceId);
    
    // Cleanup plugins
    const plugins = this.workspacePlugins.get(workspaceId);
    if (plugins) {
      plugins.forEach(async (plugin) => {
        try {
          await plugin.cleanup();
        } catch (error) {
          logger.error('Plugin cleanup failed', { error });
        }
      });
    }
    
    this.workspacePlugins.delete(workspaceId);
    
    logger.info('Workspace cache invalidated', { workspaceId });
  }

  /**
   * Test all integrations for a workspace
   */
  async testWorkspaceIntegrations(workspaceId: string): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();
    const plugins = this.workspacePlugins.get(workspaceId);

    if (!plugins) {
      await this.loadWorkspaceTools(workspaceId);
      return this.testWorkspaceIntegrations(workspaceId);
    }

    for (const [type, plugin] of plugins) {
      try {
        const isConnected = await plugin.testConnection();
        results.set(type, isConnected);
        
        logger.info('Integration test', {
          workspaceId,
          type,
          success: isConnected,
        });
      } catch (error) {
        results.set(type, false);
        logger.error('Integration test failed', {
          workspaceId,
          type,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return results;
  }

  /**
   * Get available integration types
   */
  getAvailableIntegrations(): string[] {
    return PluginRegistry.getAvailablePlugins();
  }

  /**
   * Clear all caches
   */
  clearAll(): void {
    // Cleanup all plugins
    this.workspacePlugins.forEach((plugins) => {
      plugins.forEach(async (plugin) => {
        try {
          await plugin.cleanup();
        } catch (error) {
          logger.error('Plugin cleanup failed', { error });
        }
      });
    });

    this.workspaceTools.clear();
    this.workspacePlugins.clear();
    
    logger.info('Tool registry cleared');
  }
}

// Singleton instance
export const dynamicToolRegistry = new DynamicToolRegistry();

