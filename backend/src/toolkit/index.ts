/**
 * Professional UX Toolkit - Main Export
 *
 * This toolkit provides professional, data-driven visualizations for UX research.
 * Instead of asking AI to generate SVGs, we provide structured JSON data that
 * gets rendered using our professional templates.
 *
 * Usage:
 * ```typescript
 * import { ToolkitRenderer } from './toolkit';
 *
 * const journeyMap = ToolkitRenderer.renderCustomerJourneyMap(data);
 * const userFlow = ToolkitRenderer.renderUserFlow(data);
 * const chart = ToolkitRenderer.renderChart(data);
 * ```
 */

export * from './types';
export { ToolkitRenderer } from './renderer/ToolkitRenderer';
export { renderCustomerJourneyMap } from './templates/CustomerJourneyMap';
export { renderUserFlow } from './templates/UserFlow';
export { renderMindMap } from './templates/MindMap';
export { renderBarChart } from './templates/charts/BarChart';
export { renderLineChart } from './templates/charts/LineChart';
export { renderPieChart } from './templates/charts/PieChart';
