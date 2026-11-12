/**
 * Signed booking access tokens (HMAC-SHA256 via Web Crypto) and
 * constant-time comparison helpers for Cloudflare Pages Functions.
 */

const textEncoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Constant-time equality check over UTF-8 byte representations.
 * Performs a fixed-cost dummy pass even on length mismatch.
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bytesA = textEncoder.encode(a);
  const bytesB = textEncoder.encode(b);
  const len = bytesA.length;

  if (len !== bytesB.length) {
    let dummy = 0;
    for (let i = 0; i < len; i++) {
      dummy |= bytesA[i] ^ bytesA[i];
    }
    return dummy < 0;
  }

  let diff = 0;
  for (let i = 0; i < len; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

/**
 * Resolves the active HMAC signing secret from environment bindings.
 * Intentionally decoupled from GENIE_API_KEY so compromise or rotation of the
 * payment gateway key cannot forge booking confirmation links.
 */
export function getBookingTokenSecret(env) {
  return String(env?.BOOKING_TOKEN_SECRET || "").trim();
}

/**
 * Resolves an optional previous HMAC secret used only for verifying links
 * across a secret rotation window (`BOOKING_TOKEN_SECRET_PREVIOUS`).
 */
export function getPreviousBookingTokenSecret(env) {
  return String(env?.BOOKING_TOKEN_SECRET_PREVIOUS || "").trim();
}

/**
 * Computes a compact URL-safe HMAC-SHA256 token (43 chars) over `${bookingId}:${invoiceId}`.
 * Returns an empty string when no secret is configured.
 */
export async function signBookingToken(bookingId, invoiceId, secret) {
  const cleanSecret = String(secret || "").trim();
  const cleanBookingId = String(bookingId || "").trim();
  const cleanInvoiceId = String(invoiceId || "").trim();
  if (!cleanSecret || !cleanBookingId || !cleanInvoiceId) return "";

  const key = await crypto.subtle.importKey(
    "raw",
    textEncoder.encode(cleanSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const payload = `${cleanBookingId}:${cleanInvoiceId}`;
  const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(payload));
  return toBase64Url(new Uint8Array(signature));
}

/**
 * Verifies a `sig` query token against `${bookingId}:${invoiceId}` using constant-time comparison.
 * Fails closed (returns false) when no signing secret is configured or if `sig` is empty/invalid.
 */
export async function verifyBookingToken(bookingId, invoiceId, sig, secret) {
  const cleanSecret = String(secret || "").trim();
  if (!cleanSecret) return false;

  const provided = String(sig || "").trim();
  if (!provided) return false;

  const expected = await signBookingToken(bookingId, invoiceId, cleanSecret);
  if (!expected) return false;

  return constantTimeEqual(expected, provided);
}

/**
 * Verifies a `sig` token against `primarySecret`, with optional fallback to
 * `previousSecret` during key rotation. Always fails closed when `primarySecret`
 * is missing, and executes constant-work verification across configured secrets.
 */
export async function verifyBookingTokenAny(bookingId, invoiceId, sig, primarySecret, previousSecret = "") {
  const cleanPrimary = String(primarySecret || "").trim();
  if (!cleanPrimary) return false;

  const primaryOk = await verifyBookingToken(bookingId, invoiceId, sig, cleanPrimary);
  const cleanPrev = String(previousSecret || "").trim();
  if (!cleanPrev || cleanPrev === cleanPrimary) {
    return primaryOk;
  }

  const prevOk = await verifyBookingToken(bookingId, invoiceId, sig, cleanPrev);
  return primaryOk || prevOk;
}
