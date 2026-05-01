import { CreditService } from './CreditService';
import { TaskTypeQualityThresholds, AutonomousRetryConfig } from '../models/CreditConfig';

/**
 * QualityConfigService
 *
 * Typed facade over CreditConfig for quality-related settings.
 * Provides task-type quality thresholds and autonomous retry configuration.
 */

const DEFAULT_THRESHOLDS: TaskTypeQualityThresholds = {
  default: 70,
  interview: 75,
  survey: 70,
  competitorAnalysis: 75,
  journeyMap: 70,
  persona: 70,
  heuristicEvaluation: 80,
  wireframe: 65,
  uiDesign: 70,
  informationArchitecture: 75,
  mindMap: 60,
  flowchart: 65,
  analysis: 70,
  exploration: 55,
  validation: 80,
};

const DEFAULT_RETRY_CONFIG: AutonomousRetryConfig = {
  enabled: true,
  maxRetries: 3,
  baseDelayMs: 5000,
  maxDelayMs: 60000,
  backoffMultiplier: 2,
  retryableErrors: [
    'timeout',
    'rate_limit',
    'temporary_failure',
    'network_error',
    'ai_service_unavailable',
  ],
};

export class QualityConfigService {
  /**
   * Get the quality threshold for a specific task type key.
   * Falls back to the `default` threshold if the key is unknown.
   */
  static async getThreshold(taskTypeKey: string): Promise<number> {
    const thresholds = await this.getAllThresholds();
    return (thresholds as any)[taskTypeKey] ?? thresholds.default;
  }

  /**
   * Get the full thresholds object.
   */
  static async getAllThresholds(): Promise<TaskTypeQualityThresholds> {
    const config = await CreditService.getConfig();
    return config.taskTypeQualityThresholds || DEFAULT_THRESHOLDS;
  }

  /**
   * Get autonomous retry configuration.
   */
  static async getRetryConfig(): Promise<AutonomousRetryConfig> {
    const config = await CreditService.getConfig();
    return config.autonomousRetryConfig || DEFAULT_RETRY_CONFIG;
  }
}
