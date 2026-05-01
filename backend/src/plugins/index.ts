import { PluginRegistry } from './IntegrationPlugin';
import { FigmaPlugin } from './FigmaPlugin';
import { GoogleAnalyticsPlugin } from './GoogleAnalyticsPlugin';
import { MiroPlugin } from './MiroPlugin';
import { MetaAdsPlugin } from './MetaAdsPlugin';
import { JiraPlugin } from './JiraPlugin';

/**
 * Register all available plugins
 * New plugins can be added here without changing any other code
 */
export function registerAllPlugins(): void {
  PluginRegistry.register(FigmaPlugin);
  PluginRegistry.register(GoogleAnalyticsPlugin);
  PluginRegistry.register(MiroPlugin);
  PluginRegistry.register(MetaAdsPlugin);
  PluginRegistry.register(JiraPlugin);
}

// Auto-register plugins when this module is imported
registerAllPlugins();

export { PluginRegistry };
export * from './IntegrationPlugin';
export * from './FigmaPlugin';
export * from './GoogleAnalyticsPlugin';
export * from './MiroPlugin';
export * from './MetaAdsPlugin';
export * from './JiraPlugin';

