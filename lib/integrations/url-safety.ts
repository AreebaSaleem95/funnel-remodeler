import dns from "dns/promises";
import net from "net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  const version = net.isIP(trimmed);
  if (version === 4) {
    return isPrivateIpv4(trimmed);
  }
  if (version === 6) {
    if (trimmed === "::" || trimmed === "::1") return true;
    if (trimmed.startsWith("::ffff:")) {
      const mapped = trimmed.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateIpv4(mapped);
    }
    // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast
    const firstHextet = Number.parseInt(trimmed.split(":")[0] || "0", 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    if ((firstHextet & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

export interface WebhookUrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
}

export function validateWebhookUrlSyntax(rawUrl: string): WebhookUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: "Webhook URL is required." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Webhook URL must be a valid URL." };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Webhook URL must use HTTPS." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "Webhook URL must not include embedded credentials." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return { valid: false, error: "Webhook URL cannot target localhost or internal domains." };
  }

  if (net.isIP(host) !== 0 && isPrivateOrReservedIp(host)) {
    return { valid: false, error: "Webhook URL cannot target private or loopback IP addresses." };
  }

  if (parsed.port && parsed.port !== "443") {
    return { valid: false, error: "Webhook URL must use standard HTTPS port 443." };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export async function assertSafeExternalWebhookUrl(
  rawUrl: string,
  options?: { skipDnsLookup?: boolean },
): Promise<string> {
  const syntax = validateWebhookUrlSyntax(rawUrl);
  if (!syntax.valid || !syntax.normalizedUrl) {
    throw new Error(syntax.error || "Invalid webhook URL.");
  }

  const parsed = new URL(syntax.normalizedUrl);
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (!options?.skipDnsLookup && net.isIP(host) === 0) {
    let addresses: Array<{ address: string }>;
    try {
      addresses = await dns.lookup(host, { all: true });
    } catch {
      throw new Error("Webhook hostname could not be resolved.");
    }
    if (addresses.length === 0) {
      throw new Error("Webhook hostname resolved to no IP addresses.");
    }
    for (const entry of addresses) {
      if (isPrivateOrReservedIp(entry.address)) {
        throw new Error("Webhook hostname resolves to a private or reserved network address.");
      }
    }
  }

  return syntax.normalizedUrl;
}
