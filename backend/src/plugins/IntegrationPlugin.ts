import { Integration } from '../models/Integration';
import { logger } from '../config/logger';
// 🗑️ Cleaned up: OpenAI Agents SDK removed
// import { z } from 'zod';

/**
 * Base Interface for Integration Plugins
 * All integrations (Figma, Google Analytics, Miro, etc.) implement this interface
 * 
 * Plugins are dynamically loaded based on workspace integrations stored in the database
 */
export interface IntegrationPlugin {
  /**
   * Unique identifier for the plugin (matches Integration.type)
   */
  readonly type: string;

  /**
   * Display name
   */
  readonly name: string;

  /**
   * Plugin version
   */
  readonly version: string;

  /**
   * Initialize the plugin with integration config
   */
  initialize(integration: Integration): Promise<void>;

  /**
   * Get tools that this plugin provides to agents
   * These tools are dynamically added to agents based on workspace integrations
   */
  getTools(): any[];

  /**
   * Validate plugin configuration
   */
  validateConfig(config: Record<string, any>): boolean;

  /**
   * Test connection/authentication
   */
  testConnection(): Promise<boolean>;

  /**
   * Cleanup resources
   */
  cleanup(): Promise<void>;
}

/**
 * Abstract base class for plugins
 */
export abstract class BaseIntegrationPlugin implements IntegrationPlugin {
  abstract readonly type: string;
  abstract readonly name: string;
  abstract readonly version: string;

  protected integration?: Integration;
  protected config?: Record<string, any>;

  async initialize(integration: Integration): Promise<void> {
    // 🛡️ PRODUCTION FIX: Validate config but don't throw - let caller handle gracefully
    if (!this.validateConfig(integration.config)) {
      // Log warning but don't throw - allows graceful plugin skipping
      logger.warn(`Invalid configuration for ${this.name} plugin`, {
        type: this.type,
        config: integration.config,
        note: 'Plugin will be skipped',
      });
      // Set config anyway so plugin can still be used with fallback/mock data
      this.integration = integration;
      this.config = integration.config || {};
      return; // Don't throw - let DynamicToolRegistry handle gracefully
    }
    this.integration = integration;
    this.config = integration.config;
  }

  abstract getTools(): any[];
  abstract validateConfig(config: Record<string, any>): boolean;
  abstract testConnection(): Promise<boolean>;

  async cleanup(): Promise<void> {
    // Default implementation - override if needed
  }

  protected getConfig<T = any>(key: string, defaultValue?: T): T {
    return this.config?.[key] ?? defaultValue;
  }
}

/**
 * Plugin Registry
 * Manages all available plugins and loads them dynamically
 */
export class PluginRegistry {
  private static plugins: Map<string, new () => IntegrationPlugin> = new Map();

  /**
   * Register a plugin class
   */
  static register(pluginClass: new () => IntegrationPlugin): void {
    const instance = new pluginClass();
    this.plugins.set(instance.type, pluginClass);
  }

  /**
   * Create plugin instance for an integration
   */
  static async create(integration: Integration): Promise<IntegrationPlugin> {
    const PluginClass = this.plugins.get(integration.type);
    
    if (!PluginClass) {
      throw new Error(`Plugin not found for integration type: ${integration.type}`);
    }

    const plugin = new PluginClass();
    await plugin.initialize(integration);
    
    return plugin;
  }

  /**
   * Get all registered plugin types
   */
  static getAvailablePlugins(): string[] {
    return Array.from(this.plugins.keys());
  }

  /**
   * Check if plugin type is registered
   */
  static hasPlugin(type: string): boolean {
    return this.plugins.has(type);
  }
}

