import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

// Reuse a single PrismaClient instance across hot reloads and warm Vercel serverless invocations
globalForPrisma.prisma = prisma;

export interface SafeDatabaseErrorInfo {
  code: string;
  name: string;
  isDatabaseUnavailable: boolean;
  isSchemaMissing: boolean;
}

/**
 * Extracts ONLY non-sensitive Prisma error codes/names for logs and health diagnostics.
 * Never returns connection strings, credentials, hostnames, or raw SQL parameters.
 */
export function classifyDatabaseError(err: unknown): SafeDatabaseErrorInfo {
  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    return {
      code: "MISSING_DATABASE_URL",
      name: "ConfigurationError",
      isDatabaseUnavailable: true,
      isSchemaMissing: false,
    };
  }

  const record =
    typeof err === "object" && err !== null
      ? (err as { code?: unknown; name?: unknown })
      : null;
  const name = typeof record?.name === "string" ? record.name : "UnknownError";
  const code = typeof record?.code === "string" ? record.code : name;

  const isSchemaMissing = code === "P2021" || code === "P2022";

  const isDatabaseUnavailable =
    isSchemaMissing ||
    name === "PrismaClientInitializationError" ||
    name === "PrismaClientRustPanicError" ||
    code === "P1000" ||
    code === "P1001" ||
    code === "P1002" ||
    code === "P1003" ||
    code === "P1017";

  return { code, name, isDatabaseUnavailable, isSchemaMissing };
}
