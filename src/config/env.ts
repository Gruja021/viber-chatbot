import dotenv from 'dotenv';

dotenv.config();

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue;
}

export const env = {
  PORT: parseInt(optional('PORT', '3000'), 10),
  NODE_ENV: optional('NODE_ENV', 'development'),
  DATABASE_URL: required('DATABASE_URL'),
  REDIS_URL: optional('REDIS_URL', 'redis://localhost:6379'),
  ADMIN_API_TOKEN: required('ADMIN_API_TOKEN'),
  ENCRYPTION_KEY: required('ENCRYPTION_KEY'),
  WEBHOOK_BASE_URL: required('WEBHOOK_BASE_URL'),
  OPENAI_API_KEY: required('OPENAI_API_KEY'),
  CHATWOOT_PLATFORM_TOKEN: process.env.CHATWOOT_PLATFORM_TOKEN || '',
  CHATWOOT_WEBHOOK_SECRET: process.env.CHATWOOT_WEBHOOK_SECRET || '',
  CHATWOOT_BASE_URL: optional('CHATWOOT_BASE_URL', 'http://localhost:3000'),
  CORS_ORIGIN: optional('CORS_ORIGIN', 'http://localhost:4200'),
  JWT_SECRET: required('JWT_SECRET'),
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_USERNAME: process.env.SMTP_USERNAME || '',
  SMTP_PASSWORD: process.env.SMTP_PASSWORD || '',
  MAILER_SENDER_EMAIL: process.env.MAILER_SENDER_EMAIL || '',
  APP_URL: process.env.APP_URL || '',
  WHATSAPP_VERIFY_TOKEN: process.env.WHATSAPP_VERIFY_TOKEN || '',
  WHATSAPP_APP_SECRET: process.env.WHATSAPP_APP_SECRET || '',
} as const;
