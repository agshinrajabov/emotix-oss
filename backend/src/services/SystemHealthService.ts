import { Server as SocketIOServer } from 'socket.io';
import { IntentClassifierService } from './IntentClassifierService';
import { logger } from '../config/logger';

interface SystemHealthSnapshot {
  cpuUsage: number;
  memoryUsage: number;
  memoryUsedMB: number;
  activeConnections: number;
  requestsPerMinute: number;
  errorRate: number;
  avgResponseTime: number;
  timestamp: string;
}

// Rolling counters reset every 60 seconds
let rpmCounter = 0;
let errorCounter = 0;
let responseTimes: number[] = [];

// Snapshot of previous cpuUsage for delta calculation
let prevCpuUsage = process.cpuUsage();
let prevCpuTime = Date.now();

/**
 * Record an incoming request (called from Express middleware).
 */
export function recordRequest(responseTimeMs: number, isError: boolean): void {
  rpmCounter++;
  if (isError) errorCounter++;
  responseTimes.push(responseTimeMs);
  // Keep only last 1000 response times to avoid unbounded memory
  if (responseTimes.length > 1000) responseTimes.shift();
}

/**
 * Collect a health snapshot from the current process state.
 */
function getSnapshot(io: SocketIOServer): SystemHealthSnapshot {
  // CPU usage delta since last call
  const nowCpu = process.cpuUsage();
  const nowTime = Date.now();
  const elapsedMs = nowTime - prevCpuTime || 1;
  const userDelta = nowCpu.user - prevCpuUsage.user;
  const sysDelta = nowCpu.system - prevCpuUsage.system;
  const cpuPercent = Math.min(100, ((userDelta + sysDelta) / (elapsedMs * 1000)) * 100);
  prevCpuUsage = nowCpu;
  prevCpuTime = nowTime;

  // Memory
  const mem = process.memoryUsage();
  const memoryUsedMB = Math.round(mem.heapUsed / 1024 / 1024);
  const memoryUsage = Math.min(100, Math.round((mem.heapUsed / mem.heapTotal) * 100));

  // Active Socket.IO connections
  const activeConnections = io.sockets.sockets.size;

  // RPM + error rate snapshot then reset
  const rpm = rpmCounter;
  const errors = errorCounter;
  rpmCounter = 0;
  errorCounter = 0;

  const avgResponseTime =
    responseTimes.length > 0
      ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
      : 0;

  return {
    cpuUsage: Math.round(cpuPercent * 10) / 10,
    memoryUsage,
    memoryUsedMB,
    activeConnections,
    requestsPerMinute: rpm,
    errorRate: Math.round((errors / Math.max(rpm, 1)) * 100) / 100,
    avgResponseTime,
    timestamp: new Date().toISOString(),
  };
}

let intervalHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Start broadcasting system health to admin:room every 15 seconds.
 * Call this once after WebSocket is initialized.
 */
export function startBroadcastLoop(io: SocketIOServer): void {
  if (intervalHandle) return; // Already started

  intervalHandle = setInterval(() => {
    try {
      const snapshot = getSnapshot(io);
      const intentMetrics = IntentClassifierService.getMetrics();
      io.to('admin:room').emit('admin:system-health', { ...snapshot, intentClassification: intentMetrics });
      logger.debug('Broadcasting admin:system-health', {
        adminSockets: io.sockets.adapter.rooms.get('admin:room')?.size ?? 0,
      });
    } catch (err) {
      logger.error('SystemHealthService broadcast error', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, 15000);

  logger.info('SystemHealthService broadcast loop started (15s interval)');
}
