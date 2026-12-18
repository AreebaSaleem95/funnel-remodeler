export interface AppConfig {
  appUrl: string;
  defaultTenantSlug: string;
  emailLiveSending: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword: string;
  smtpFromEmail: string;
  smtpFromName: string;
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

export type EmailDeliveryMode = "live_smtp" | "live_resend" | "simulation_only";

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

export function formatSenderAddress(name: string, email: string): string {
  const cleanName = name.replace(/[\r\n<>"]/g, "").trim() || "Oakline Kitchen & Bath";
  const cleanEmail = email.replace(/[\r\n<>\s]/g, "").trim() || "demo@etalogics.com";
  return `${cleanName} <${cleanEmail}>`;
}

export function getAppConfig(): AppConfig {
  const isProduction = process.env.NODE_ENV === "production";
  const emailLiveSending = process.env.EMAIL_LIVE_SENDING === "true";
  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const smtpHost = (process.env.SMTP_HOST || "").trim();
  const parsedSmtpPort = Number.parseInt((process.env.SMTP_PORT || "465").trim(), 10);
  const smtpPort = Number.isFinite(parsedSmtpPort) && parsedSmtpPort > 0 && parsedSmtpPort <= 65535
    ? parsedSmtpPort
    : 465;
  const smtpUser = (process.env.SMTP_USER || "").trim();
  const smtpPassword = (process.env.SMTP_PASSWORD || "").trim();
  const smtpFromEmail = (process.env.SMTP_FROM_EMAIL || "demo@etalogics.com").trim();
  const smtpFromName = (process.env.SMTP_FROM_NAME || "Oakline Kitchen & Bath").trim();
  const defaultFormattedSender = formatSenderAddress(smtpFromName, smtpFromEmail);

  return {
    appUrl: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, ""),
    defaultTenantSlug: process.env.DEFAULT_TENANT_SLUG || "oakline-kitchen-bath",
    emailLiveSending,
    smtpHost,
    smtpPort,
    smtpUser,
    smtpPassword,
    smtpFromEmail,
    smtpFromName,
    resendApiKey,
    emailFrom: (process.env.EMAIL_FROM || "").trim() || defaultFormattedSender,
    ownerNotificationEmail:
      (process.env.OWNER_NOTIFICATION_EMAIL || "").trim() || "demo@etalogics.com",
    bookingUrl:
      process.env.BOOKING_URL || "https://cal.com/areeba-saleem-wmw8nywe",
    bookingWebhookSecret: (process.env.BOOKING_WEBHOOK_SECRET || "").trim(),
    cronSecret: (process.env.CRON_SECRET || "").trim(),
    sessionSecret: (process.env.SESSION_SECRET || "").trim() || DEFAULT_DEV_SESSION_SECRET,
    internalAlertEmail:
      (process.env.INTERNAL_ALERT_EMAIL || "demo@etalogics.com").trim(),
    googleServiceAccountJson: (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim(),
    googleServiceAccountEmail: (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "").trim(),
    googleServiceAccountPrivateKey: (process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY || "").trim(),
    isProduction,
  };
}

export function isSmtpConfigured(config: AppConfig = getAppConfig()): boolean {
  if (!config.smtpHost || isPlaceholderValue(config.smtpHost)) return false;
  if (!config.smtpUser || isPlaceholderValue(config.smtpUser)) return false;
  if (!config.smtpPassword || isPlaceholderValue(config.smtpPassword)) return false;
  if (!config.smtpFromEmail || !config.smtpFromEmail.includes("@")) return false;
  if (isExampleEmailDomain(config.smtpFromEmail)) return false;
  return config.smtpPort > 0 && config.smtpPort <= 65535;
}

export function canSendLiveSmtp(config: AppConfig = getAppConfig()): boolean {
  return config.emailLiveSending && isSmtpConfigured(config);
}

export function resolveEmailDeliveryMode(
  config: AppConfig = getAppConfig(),
  fromAddress?: string,
): EmailDeliveryMode {
  if (canSendLiveSmtp(config)) return "live_smtp";
  if (canSendLiveEmails(config, fromAddress)) return "live_resend";
  return "simulation_only";
}

export function resolveEffectiveSender(
  tenantSenderEmail?: string | null,
  config: AppConfig = getAppConfig(),
): string {
  const configuredSender = formatSenderAddress(config.smtpFromName, config.smtpFromEmail);
  if (isSmtpConfigured(config)) {
    return configuredSender;
  }
  const candidate = (tenantSenderEmail || "").trim();
  if (candidate && !isExampleEmailDomain(candidate)) {
    return candidate;
  }
  return configuredSender;
}

export function resolveEffectiveOwnerEmail(
  tenantOwnerEmail?: string | null,
  config: AppConfig = getAppConfig(),
): string {
  const candidate = (tenantOwnerEmail || "").trim();
  const explicitEnvOwner = (process.env.OWNER_NOTIFICATION_EMAIL || "").trim();
  if (candidate && !isExampleEmailDomain(candidate)) {
    return candidate;
  }
  if (explicitEnvOwner && !isExampleEmailDomain(explicitEnvOwner)) {
    return explicitEnvOwner;
  }
  return candidate || config.ownerNotificationEmail;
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
    const smtpReady = isSmtpConfigured(config);
    const resendReady =
      !isPlaceholderValue(config.resendApiKey) && !isExampleEmailDomain(config.emailFrom);
    if (!smtpReady && !resendReady) {
      issues.push(
        "Configure verified SMTP credentials (SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASSWORD/SMTP_FROM_EMAIL) or RESEND_API_KEY + non-example EMAIL_FROM when EMAIL_LIVE_SENDING=true.",
      );
    }
  }
  return issues;
}
