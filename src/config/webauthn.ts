// src/config/webauthn.ts

/**
 * WebAuthn configuration that works BOTH online and offline.
 *
 * How RP ID works:
 *  - localhost        → works over http://localhost
 *  - yourdomain.com   → works over https://yourdomain.com (and any subdomain)
 *
 * Rules from the WebAuthn spec:
 *  - rpID must be the bare domain (no protocol, no port)
 *  - origin MUST include the protocol and port exactly as the browser sees it
 *  - rpID must be a suffix of the origin's hostname
 */

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

// Derive rpID from FRONTEND_URL automatically if not explicitly set.
function deriveRpID(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname; // "localhost" or "yourdomain.com"
  } catch {
    return "localhost";
  }
}

// Explicit env override wins; otherwise auto-derive from FRONTEND_URL.
export const rpID = process.env.WEBAUTHN_RP_ID || deriveRpID(FRONTEND_URL);

// Origin must match exactly what the browser sends.
export const origin = process.env.WEBAUTHN_ORIGIN || FRONTEND_URL;

export const rpName = process.env.WEBAUTHN_RP_NAME || "MisterFyber";

// Optional: list of additional allowed origins (e.g. preview URLs, www variant)
// Useful when you want the SAME deployment to accept multiple domains.
export const allowedOrigins: string[] = (() => {
  const list = new Set<string>([origin]);

  // Auto-add www/non-www variants of the same domain
  try {
    const u = new URL(origin);
    if (u.hostname !== "localhost") {
      if (u.hostname.startsWith("www.")) {
        list.add(
          `${u.protocol}//${u.hostname.replace(/^www\./, "")}${u.port ? ":" + u.port : ""}`,
        );
      } else {
        list.add(
          `${u.protocol}//www.${u.hostname}${u.port ? ":" + u.port : ""}`,
        );
      }
    }
  } catch {
    /* ignore */
  }

  // Extra origins from env (comma separated)
  if (process.env.WEBAUTHN_EXTRA_ORIGINS) {
    process.env.WEBAUTHN_EXTRA_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((o) => list.add(o));
  }

  return Array.from(list);
})();

// Log once on startup so you can spot config issues quickly
console.log("[webauthn] rpID     =", rpID);
console.log("[webauthn] origin   =", origin);
console.log("[webauthn] allowed  =", allowedOrigins.join(", "));
