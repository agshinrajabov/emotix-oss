import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import passport from 'passport';
import * as Sentry from '@sentry/node';
import { config } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { configurePassport } from './config/passport';
import { apiLimiter } from './middleware/rateLimiter';
import { requestDeduplication, endpointRateLimiter } from './middleware/requestDeduplication';
import { recordRequest } from './services/SystemHealthService';

// Import routes
import authRoutes from './routes/auth';
import workspaceRoutes from './routes/workspaces';
import agentRoutes from './routes/agents';
import projectRoutes from './routes/projects';
import taskRoutes from './routes/tasks';
import integrationRoutes from './routes/integrations';
import analyticsRoutes from './routes/analytics';
import connectionRoutes from './routes/connections';
import approvalRoutes from './routes/approvals';
import researchSourceRoutes from './routes/researchSources';
import memoryRoutes from './routes/memories';
import { wireframeRoutes } from './routes/wireframes';
import { designRoutes } from './routes/designs';
import agentChatRoutes from './routes/agentChat';
import agentToolRoutes from './routes/agentTools';
import deliverableRoutes from './routes/deliverables';
import billingRoutes from './routes/billing';
import superadminRoutes from './routes/superadmin';
import usageRoutes from './routes/usage';
import supportRoutes from './routes/support';
import backgroundAgentRoutes from './routes/backgroundAgents';
import announcementRoutes from './routes/announcements';
import onboardingRoutes from './routes/onboarding';
import autonomousRoutes from './routes/autonomous';
import deliveryPackageRoutes from './routes/deliveryPackages';
import adminAnalyticsRoutes from './routes/admin/analytics';
import creditRoutes from './routes/credits';
import digitalOfficeRoutes from './routes/products.new'; // 🏢 Digital Office
import workflowRoutes from './routes/workflows'; // 🔄 Agent Workflow Canvas
import templateRoutes from './routes/templates'; // 📋 Template Marketplace
import pulseRoutes from './routes/pulse'; // 📊 Weekly Project Pulse
import deploymentRoutes from './routes/deployment'; // 🚀 Cloudflare Deployments
import websiteEditorRoutes from './routes/websiteEditor'; // 🎨 Visual Website Editor
import scheduledRoutes from './routes/scheduled'; // 📧 Scheduled Tasks (re-engagement, etc.)
import landingPageAnalyticsRoutes from './routes/landingPageAnalytics'; // 📊 Landing Page Analytics
import competitorAlertRoutes from './routes/competitorAlerts'; // 🔍 Competitor Alerts
import emailSequenceRoutes from './routes/emailSequences'; // ✉️ Email Sequences
import pitchDeckRoutes from './routes/pitchDeck'; // 🎤 Pitch Deck Generation
import validationIterationRoutes from './routes/validationIterations'; // 🔄 Validation Iterations
import interviewGuideRoutes from './routes/interviewGuides'; // 🎤 Interview Guides
import sessionRoutes from './routes/sessions'; // 💬 Chat-First Sessions (006-chat-first-ux)
import startupApplicationRoutes from './routes/startupApplications'; // 🚀 Startup Program (021)
import blogAdminRoutes from './routes/blog-admin'; // 📝 Blog CMS Admin (023)
import blogPublicRoutes from './routes/blog-public'; // 📝 Blog CMS Public (023)
import validationRoutes from './routes/validation'; // 📊 Market Validation Engine (052)
import promoRoutes from './routes/promo'; // 🏷️ Promo Code System (053)
import portfolioRoutes from './routes/portfolio'; // 📊 Portfolio Comparison (054)
import roastRoutes from './routes/roast'; // 🔥 Roast My Startup (055)
import webhookRoutes from './routes/webhooks'; // 📧 Resend Email Webhooks

export const createApp = (): Express => {
  const app = express();

  // ⚠️ CRITICAL: Trust proxy in production (Nginx reverse proxy)
  // This ensures req.ip and X-Forwarded-* headers work correctly
  // Use '1' to trust the first proxy (Nginx) only - more secure than 'true'
  if (config.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  // Security middleware with CSP configured for WebSocket + API usage
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'", 'wss:', 'ws:', 'https://api.stripe.com', 'https://api.openai.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          frameSrc: ["'self'", 'https://js.stripe.com'],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: [],
        },
      },
    })
  );
  
  // CORS configuration - must be after helmet and before routes
  app.use(
    cors({
      origin: config.cors.origin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
      exposedHeaders: ['Content-Range', 'X-Content-Range', 'X-CSRF-Token'],
      maxAge: 600, // 10 minutes - cache preflight requests
    })
  );

  // Stripe webhook needs raw body (MUST be before express.json())
  app.use('/api/billing/webhook', express.raw({ type: 'application/json' }));
  app.use('/api/credits/webhook', express.raw({ type: 'application/json' }));

  // Analytics beacon sends as text/plain (MUST be before express.json())
  app.use('/api/lp-analytics/event', express.text({ type: 'text/plain', limit: '1kb' }));

  // System health RPM tracking middleware (024-superadmin-overhaul)
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      recordRequest(Date.now() - start, res.statusCode >= 500);
    });
    next();
  });

  // Body parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Cookie parsing middleware (for httpOnly cookies)
  app.use(cookieParser());

  // Initialize Passport for OAuth
  configurePassport();
  app.use(passport.initialize());

  // 🔥 Roast screenshots are public (no auth required)
  app.use('/uploads/roast', express.static(path.join(__dirname, '../uploads/roast')));

  // 🔒 Serve static files (uploaded attachments) - with authentication
  // NOTE: In production, use signed URLs or CDN instead of serving directly
  app.use('/uploads', (req, res, next) => {
    // Allow public access in development only
    if (config.nodeEnv === 'development') {
      return next();
    }

    // In production, require authentication
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ error: 'Authentication required to access files' });
    }

    try {
      const jwt = require('jsonwebtoken');
      jwt.verify(token, config.jwt.secret);
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  }, express.static(path.join(__dirname, '../uploads')));

  // Health check endpoint (no rate limit)
  app.get('/health', async (_req, res) => {
    const checks: Record<string, string> = {};

    // Database check
    try {
      const { AppDataSource } = require('./config/database');
      await AppDataSource.query('SELECT 1');
      checks.database = 'ok';
    } catch {
      checks.database = 'failed';
    }

    // Redis check
    try {
      const { redis } = require('./config/redis');
      if (redis?.status === 'ready') {
        await redis.ping();
        checks.redis = 'ok';
      } else {
        checks.redis = 'not_connected';
      }
    } catch {
      checks.redis = 'failed';
    }

    const allHealthy = Object.values(checks).every(v => v === 'ok');
    const status = allHealthy ? 'ok' : 'degraded';

    res.status(allHealthy ? 200 : 503).json({
      status,
      timestamp: new Date().toISOString(),
      checks,
    });
  });

  // 🐛 Sentry test endpoint (only in development)
  if (config.nodeEnv === 'development') {
    app.get('/debug-sentry', (_req, _res) => {
      throw new Error('My first Sentry error!');
    });
  }

  // 🔒 Global API rate limiting (1000 requests/hour per IP)
  // Excludes: /health, /api/billing/webhook (Stripe needs no limit)
  app.use('/api', (req, res, next) => {
    // Skip rate limit for Stripe webhook
    if (req.path === '/billing/webhook' || req.path === '/credits/webhook') {
      return next();
    }
    return apiLimiter(req, res, next);
  });

  // 🔄 Request deduplication - prevents consecutive duplicate requests
  // Only for mutating operations (POST, PUT, PATCH, DELETE)
  app.use('/api', requestDeduplication({
    windowMs: 2000, // 2 second deduplication window
    skipMethods: ['GET', 'HEAD', 'OPTIONS'],
    skipPaths: [
      '/api/billing/webhook',
      '/api/credits/webhook',
      '/api/auth/magic-login', // Magic links may be clicked multiple times
      '/api/superadmin/blog', // Blog admin CRUD — CSRF already protects, dedup blocks retries
      /\/api\/workspaces\/[^/]+\/typing/, // Typing indicators
    ],
    trackInSentry: true,
  }));

  // 🚦 Endpoint-specific rate limiting (in addition to global)
  app.use('/api', endpointRateLimiter());

  // Public session routes (NO auth — must be before authenticated routes)
  app.use('/api/sessions', sessionRoutes); // Public routes (/public/:token) are first in the router

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/workspaces', workspaceRoutes);
  app.use('/api/agents', agentRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/integrations', integrationRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/connections', connectionRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/research-sources', researchSourceRoutes);
  app.use('/api/memories', memoryRoutes);
  app.use('/api/wireframes', wireframeRoutes);
  app.use('/api/designs', designRoutes);
  app.use('/api/agent-chat', agentChatRoutes);
  app.use('/api/agent-tools', agentToolRoutes);
  app.use('/api/deliverables', deliverableRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/superadmin', superadminRoutes);
  app.use('/api/usage', usageRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/background-agents', backgroundAgentRoutes);
  app.use('/api/announcements', announcementRoutes);
  app.use('/api/onboarding', onboardingRoutes);
  app.use('/api/autonomous', autonomousRoutes);
  app.use('/api/delivery-packages', deliveryPackageRoutes);
  app.use('/api/credits', creditRoutes);
  app.use('/api/admin/analytics', adminAnalyticsRoutes);
  app.use('/api/digital-office', digitalOfficeRoutes); // 🏢 Digital Office
  app.use('/api/workflows', workflowRoutes); // 🔄 Agent Workflow Canvas
  app.use('/api/templates', templateRoutes); // 📋 Template Marketplace
  app.use('/api/webhooks', webhookRoutes); // 📧 Resend Email Webhooks — public, no auth
  app.use('/api/roast', roastRoutes); // 🔥 Roast My Startup (055) — public, no auth, must be before catch-all /api routes
  app.use('/api/public/blog', blogPublicRoutes); // 📝 Blog CMS Public (023) — must be before catch-all /api routes
  app.use('/api', pulseRoutes); // 📊 Weekly Project Pulse
  app.use('/api', deploymentRoutes); // 🚀 Cloudflare Deployments
  app.use('/api/website-editor', websiteEditorRoutes); // 🎨 Visual Website Editor
  app.use('/api/scheduled', scheduledRoutes); // 📧 Scheduled Tasks (re-engagement, etc.)
  app.use('/api/lp-analytics', landingPageAnalyticsRoutes); // 📊 Landing Page Analytics
  app.use('/api', competitorAlertRoutes); // 🔍 Competitor Alerts
  app.use('/api', emailSequenceRoutes); // ✉️ Email Sequences
  app.use('/api', pitchDeckRoutes); // 🎤 Pitch Deck Generation
  app.use('/api', validationIterationRoutes); // 🔄 Validation Iterations
  app.use('/api', interviewGuideRoutes); // 🎤 Interview Guides
  // Sessions routes already mounted above (before auth routes) for public endpoint access
  app.use('/api/startup-applications', startupApplicationRoutes); // 🚀 Startup Program (021)
  app.use('/api/superadmin/blog', blogAdminRoutes); // 📝 Blog CMS Admin (023)
  app.use('/api/superadmin/promos', promoRoutes); // 🏷️ Promo Code System (053)
  app.use('/api/validation', validationRoutes); // 📊 Market Validation Engine (052)
  app.use('/api/portfolio', portfolioRoutes); // 📊 Portfolio Comparison (054)


  // ⚠️ CRITICAL: Sentry error handler must be BEFORE custom error handlers
  Sentry.setupExpressErrorHandler(app);

  // Custom error handling (after Sentry)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
