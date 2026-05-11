import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';
import { existsSync } from 'fs';

// Load .env file from project root. Try multiple paths in order of priority.
const possiblePaths = [
  // 1. From cwd (most reliable in production via PM2)
  path.resolve(process.cwd(), '.env'),
  // 2. Relative from dist/config to backend root (dist/config/../.. = backend/)
  path.resolve(__dirname, '../..', '.env'),
  // 3. Relative from src/config (for development)
  path.resolve(__dirname, '..', '.env'),
];

let result: ReturnType<typeof dotenv.config> | null = null;
let loadedPath: string | null = null;

// Try each path until we find one that works
// ⚠️ CRITICAL: Use override: true to ensure .env values override existing env vars
for (const envFilePath of possiblePaths) {
  // Check if file exists first (faster than trying to load)
  if (existsSync(envFilePath)) {
    result = dotenv.config({ 
      path: envFilePath,
      override: true // Force override existing env vars with .env file values
    });
    if (!result.error && result.parsed) {
      loadedPath = envFilePath;
      break;
    }
  }
}

// If no file found, try loading anyway (dotenv might handle missing files)
if (!loadedPath) {
  for (const envFilePath of possiblePaths) {
    result = dotenv.config({ 
      path: envFilePath,
      override: true // Force override existing env vars with .env file values
    });
    if (!result.error && result.parsed) {
      loadedPath = envFilePath;
      break;
    }
  }
}

// If still not found, show warning
if (!loadedPath && process.env.NODE_ENV === 'production') {
  console.warn('⚠️  Warning: .env file not found. Tried paths:');
  possiblePaths.forEach(p => {
    const exists = existsSync(p);
    console.warn(`   - ${p} ${exists ? '(✅ exists)' : '(❌ not found)'}`);
  });
  console.warn('   Current __dirname:', __dirname);
  console.warn('   Current process.cwd():', process.cwd());
}

// Read NODE_ENV early (before schema parsing) so we can require certain vars in production
const isProduction = process.env.NODE_ENV === 'production';

const envSchema = z.object({
  // Server
  PORT: z.string().default('3001'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  
  // Database (defaults are for development only — production must define these via .env)
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.string().default('5432'),
  // No defaults in production — fail loudly so a missing .env doesn't silently fall back
  DB_USERNAME: isProduction
    ? z.string().min(1, 'DB_USERNAME must be set in production (.env file required)')
    : z.string().default('emotix'),
  DB_PASSWORD: isProduction
    ? z.string().min(1, 'DB_PASSWORD must be set in production (.env file required)')
    : z.string().default('emotix'),
  DB_DATABASE: isProduction
    ? z.string().min(1, 'DB_DATABASE must be set in production (.env file required)')
    : z.string().default('emotix'),
  
  // Redis
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.string().default('6379'),
  
  // JWT
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.string().default('30d'),
  
  // OpenAI
  OPENAI_API_KEY: z.string().min(1),
  
  // DeepSeek (Optional - for hybrid AI strategy)
  DEEPSEEK_API_KEY: z.string().optional(),
  
  // Serper (Web Search API) — Deprecated: replaced by SearXNG self-hosted (020-searxng-replace). Safe to remove from .env.
  SERPER_API_KEY: z.string().optional(),

  // Tavily (Web Search API) — Optional third-tier fallback after SearXNG and Serper
  TAVILY_API_KEY: z.string().optional(),
  
  // Stripe (Payment Processing)
  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_CREDIT_WEBHOOK_SECRET: z.string().optional(), // For credit purchases webhook
  
  // Resend (Email Service)
  RESEND_API_KEY: z.string().min(1),
  
  // CORS
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  SUPERADMIN_URL: z.string().url().default('http://localhost:3002'),
  LANDING_PAGE_URL: z.string().url().optional(),
  // Backend URL (for OAuth callbacks and API base URL)
  BACKEND_URL: z.string().url().optional(),
  
  // Background Workers (Set to 'true' on only ONE instance)
  ENABLE_BG_WORKERS: z.string().default('false'),
  
  // SMTP / Email
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.string().default('587'),
  SMTP_SECURE: z.string().default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  
  // Google OAuth 2.0 Configuration (for Google Analytics integration)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  
  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  
  // Sentry (Error Tracking)
  SENTRY_DSN: z.string().optional(),
  SENTRY_RELEASE: z.string().optional(),
  
  // Cloudflare (Static Site Deployments)
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_PAGES_DOMAIN: z.string().default('emotix.app'),
  CLOUDFLARE_PROJECT_PREFIX: z.string().default('emotix'),

  // Meta (Facebook/Instagram) Ads Integration
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_REDIRECT_URI: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  
  // Print a more descriptive error message in production
  if (isProduction) {
    console.error('\n💡 TIP: Check your .env file at the backend root');
    console.error('   Make sure DB_USERNAME, DB_PASSWORD, and DB_DATABASE are set!');
    console.error('   Current working directory:', process.cwd());
    if (loadedPath) {
      console.error(`   .env file was found at: ${loadedPath}`);
      console.error('   But values are not being loaded. Check file permissions and format.');
    } else {
      console.error('   .env file was NOT found. Check the path above.');
    }
  }
  
  process.exit(1);
}

const env = parsed.data;

export const config = {
  port: parseInt(env.PORT, 10),
  nodeEnv: env.NODE_ENV,
  db: {
    host: env.DB_HOST,
    port: parseInt(env.DB_PORT, 10),
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
  },
  redis: {
    host: env.REDIS_HOST,
    port: parseInt(env.REDIS_PORT, 10),
  },
  jwt: {
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
  },
  openai: {
    apiKey: env.OPENAI_API_KEY,
  },
  deepseek: {
    apiKey: env.DEEPSEEK_API_KEY,
  },
  serper: {
    apiKey: env.SERPER_API_KEY, // Deprecated — not called when SearXNG is active
  },
  tavily: {
    apiKey: env.TAVILY_API_KEY,
  },
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
  },
  resend: {
    apiKey: env.RESEND_API_KEY,
  },
  cors: {
    origin: [
      env.FRONTEND_URL,
      env.SUPERADMIN_URL,
      env.LANDING_PAGE_URL || 'https://emotix.co',
      'https://www.emotix.co',
    ].filter(Boolean) as string[],
    credentials: true,
  },
  superadminUrl: env.SUPERADMIN_URL,
  enableBackgroundWorkers: env.ENABLE_BG_WORKERS === 'true',
  smtp: {
    host: env.SMTP_HOST,
    port: parseInt(env.SMTP_PORT, 10),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
  },
  google: {
    clientId: env.GOOGLE_CLIENT_ID || '',
    clientSecret: env.GOOGLE_CLIENT_SECRET || '',
    // Use GOOGLE_REDIRECT_URI if provided, otherwise construct from BACKEND_URL or default to localhost
    callbackUrl: env.GOOGLE_REDIRECT_URI || 
      (env.BACKEND_URL ? `${env.BACKEND_URL}/api/auth/google/callback` : 'http://localhost:3001/api/auth/google/callback'),
  },
  backendUrl: env.BACKEND_URL || (env.NODE_ENV === 'production' ? undefined : 'http://localhost:3001'),
  frontendUrl: env.FRONTEND_URL,
  logLevel: env.LOG_LEVEL,
  meta: {
    appId: env.META_APP_ID || '',
    appSecret: env.META_APP_SECRET || '',
    redirectUri: env.META_REDIRECT_URI ||
      (env.BACKEND_URL ? `${env.BACKEND_URL}/api/integrations/meta-ads/callback` : 'http://localhost:3001/api/integrations/meta-ads/callback'),
  },
} as const;

