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
 */
export function getBookingTokenSecret(env) {
  return String(env?.BOOKING_TOKEN_SECRET || env?.GENIE_API_KEY || "").trim();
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
 * Permits access only when no signing secret is configured.
 */
export async function verifyBookingToken(bookingId, invoiceId, sig, secret) {
  const cleanSecret = String(secret || "").trim();
  if (!cleanSecret) return true;

  const provided = String(sig || "").trim();
  if (!provided) return false;

  const expected = await signBookingToken(bookingId, invoiceId, cleanSecret);
  if (!expected) return false;

  return constantTimeEqual(expected, provided);
}
