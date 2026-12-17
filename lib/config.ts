export interface AppConfig {
  appUrl: string;
  defaultTenantSlug: string;
  emailLiveSending: boolean;
  resendApiKey: string;
  emailFrom: string;
  ownerNotificationEmail: string;
  bookingUrl: string;
  bookingWebhookSecret: string;
  cronSecret: string;
  sessionSecret: string;
  internalAlertEmail: string;
  googleServiceAccountJson: string;
  googleServiceAccountEmail: string;
  googleServiceAccountPrivateKey: string;
  isProduction: boolean;
}

const DEFAULT_DEV_SESSION_SECRET =
  "local-development-session-secret-change-in-production-64chars";

export function isPlaceholderValue(value: string): boolean {
  const lower = value.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.includes("placeholder") ||
    lower.includes("replace_with") ||
    lower.includes("change-in-production") ||
    lower.includes("simulation") ||
    lower === "changeme" ||
    lower === "secret"
  );
}

export function isExampleEmailDomain(address: string): boolean {
  const lower = address.trim().toLowerCase();
  return /@[^>\s]*example\.(com|org|net)\b/.test(lower);
}

export function getAppConfig(): AppConfig {
  const isProduction = process.env.NODE_ENV === "production";
  const emailLiveSending = process.env.EMAIL_LIVE_SENDING === "true";
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();

  return {
    appUrl: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
    defaultTenantSlug: process.env.DEFAULT_TENANT_SLUG || "oakline-kitchen-bath",
    emailLiveSending,
    resendApiKey,
    emailFrom:
      process.env.EMAIL_FROM || "Oakline Kitchen & Bath <quotes@oaklinekitchenbath.example.com>",
    ownerNotificationEmail:
      process.env.OWNER_NOTIFICATION_EMAIL || "owner@oaklinekitchenbath.example.com",
    bookingUrl:
      process.env.BOOKING_URL || "https://cal.com/oakline-kitchen-bath/design-consultation",
    bookingWebhookSecret: (process.env.BOOKING_WEBHOOK_SECRET || "").trim(),
    cronSecret: (process.env.CRON_SECRET || "").trim(),
    sessionSecret: (process.env.SESSION_SECRET || "").trim() || DEFAULT_DEV_SESSION_SECRET,
    internalAlertEmail:
      (process.env.INTERNAL_ALERT_EMAIL || "ops-alerts@etalogics.example.com").trim(),
    googleServiceAccountJson: (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim(),
    googleServiceAccountEmail: (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim(),
    googleServiceAccountPrivateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").trim(),
    isProduction,
  };
}

export function isValidProductionSecret(secret: string, minLength = 32): boolean {
  const trimmed = secret.trim();
  if (trimmed.length < minLength) return false;
  if (trimmed === DEFAULT_DEV_SESSION_SECRET) return false;
  if (isPlaceholderValue(trimmed)) return false;
  return true;
}

export function canSendLiveEmails(
  config: AppConfig = getAppConfig(),
  fromAddress?: string,
): boolean {
  if (!config.emailLiveSending) return false;
  if (isPlaceholderValue(config.resendApiKey)) return false;
  const sender = fromAddress || config.emailFrom;
  if (isExampleEmailDomain(sender)) return false;
  return true;
}

export function validateProductionEnv(config: AppConfig = getAppConfig()): string[] {
  const issues: string[] = [];
  if (!process.env.DATABASE_URL || isPlaceholderValue(process.env.DATABASE_URL)) {
    issues.push("DATABASE_URL is missing or uses a placeholder password.");
  } else if (config.isProduction && !process.env.DATABASE_URL.includes("sslmode=require")) {
    issues.push("DATABASE_URL should enforce TLS (sslmode=require) for Neon PostgreSQL in production.");
  }
  if (config.isProduction && (!process.env.DIRECT_URL || isPlaceholderValue(process.env.DIRECT_URL))) {
    issues.push("DIRECT_URL should be set to the Neon direct (unpooled) connection string for migrations.");
  }
  if (!isValidProductionSecret(config.sessionSecret, 32)) {
    issues.push("SESSION_SECRET must be a non-placeholder random string of at least 32 characters.");
  }
  if (!isValidProductionSecret(config.cronSecret, 16)) {
    issues.push("CRON_SECRET must be a non-placeholder random string of at least 16 characters.");
  }
  if (!isValidProductionSecret(config.bookingWebhookSecret, 16)) {
    issues.push(
      "BOOKING_WEBHOOK_SECRET must be a non-placeholder random string of at least 16 characters.",
    );
  }
  if (config.isProduction && !config.appUrl.startsWith("https://")) {
    issues.push("NEXT_PUBLIC_APP_URL should use https:// in production.");
  }
  if (config.emailLiveSending) {
    if (isPlaceholderValue(config.resendApiKey)) {
      issues.push("RESEND_API_KEY must be set when EMAIL_LIVE_SENDING=true.");
    }
    if (isExampleEmailDomain(config.emailFrom)) {
      issues.push("EMAIL_FROM must use a Resend-verified non-example domain when live sending is on.");
    }
  }
  return issues;
}
