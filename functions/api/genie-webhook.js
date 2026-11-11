/**
 * Cloudflare Pages Function: /api/genie-webhook
 * Official Global & Single-Transaction Webhook Listener for Dialog Genie Business Connect (v2):
 *  - Supports GET/OPTIONS verification checks from Dialog Genie Merchant Portal
 *  - Fail-closed authentication: requires EITHER valid SHA-256 X-Signature OR
 *    live verification via GET /public/v2/transactions/{transactionId}
 *  - Verifies paid state, localId match, and paid amount >= expected booking charge
 *  - Delegates idempotent email/Telegram/Sheets dispatch to `_lib/dispatch.js`
 */

import { constantTimeEqual } from "./_lib/booking-token.js";
import {
  ADMIN_EMAIL_DEFAULT,
  dispatchConfirmedBookingNotifications,
  dispatchGenericGenieAlert,
  getGenieBaseHost,
  isConfirmedPaymentState,
  mapD1RowToBooking,
  verifyGenieTransactionForBooking
} from "./_lib/dispatch.js";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyGenieWebhookSignature(request, apiKey) {
  const signature = (request.headers.get("X-Signature") || request.headers.get("x-signature") || "").trim();
  if (!signature) return { provided: false, valid: false };
  if (!apiKey) return { provided: true, valid: false };

  const nonce = request.headers.get("X-Signature-Nonce") || request.headers.get("x-signature-nonce") || "";
  const timestamp = request.headers.get("X-Signature-Timestamp") || request.headers.get("x-signature-timestamp") || "";
  const expected = await sha256Hex(`${nonce}${timestamp}${apiKey.trim()}`);

  return {
    provided: true,
    valid: constantTimeEqual(signature.toLowerCase(), expected.toLowerCase())
  };
}

async function fetchGenieTransaction(env, apiKey, genieTxId) {
  const genieBaseHost = getGenieBaseHost(env);
  const res = await fetch(`${genieBaseHost}/public/v2/transactions/${encodeURIComponent(genieTxId)}`, {
    headers: {
      Accept: "application/json",
      Authorization: apiKey.trim()
    }
  });
  if (!res.ok) return { ok: false, status: res.status, data: null };
  const data = await res.json().catch(() => null);
  return { ok: Boolean(data && typeof data === "object"), status: res.status, data };
}

export async function onRequestGet() {
  return new Response(
    JSON.stringify({
      ok: true,
      service: "LankaWayfinder Dialog Genie Business v2 Webhook Listener",
      endpoint: "/api/genie-webhook",
      methods: ["POST", "GET", "OPTIONS"]
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }
    }
  );
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Signature, X-Signature-Nonce, X-Signature-Timestamp"
    }
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";
  const adminEmail = (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT;

  try {
    const apiKey = String(env?.GENIE_API_KEY || "").trim();
    if (!apiKey) {
      return jsonResponse({ error: "Unverified webhook: GENIE_API_KEY not configured" }, 401);
    }

    const sigCheck = await verifyGenieWebhookSignature(request, apiKey);
    if (sigCheck.provided && !sigCheck.valid) {
      return jsonResponse({ error: "Invalid webhook signature" }, 401);
    }

    const payload = await request.json().catch(() => ({}));
    let bookingId = String(payload.localId || payload.bookingId || "").trim();
    const genieTxId = String(payload.transactionId || payload.id || "").trim();
    let state = String(payload.state || payload.status || "").toUpperCase().trim();

    const canLookupTx = Boolean(genieTxId && !genieTxId.startsWith("GENIE-READY-") && genieTxId.length >= 16);
    let bookingRow = null;

    if (env?.DB && bookingId) {
      bookingRow = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
    }

    if (!sigCheck.valid) {
      // No valid X-Signature: fail closed unless mandatory live Genie API verification succeeds
      if (!canLookupTx) {
        return jsonResponse({ error: "Unverified webhook: valid X-Signature or Genie transactionId required" }, 401);
      }

      let txLookup;
      try {
        txLookup = await fetchGenieTransaction(env, apiKey, genieTxId);
      } catch (lookupErr) {
        console.warn("Mandatory Genie transaction lookup failed:", lookupErr?.message || lookupErr);
        return jsonResponse({ error: "Unverified webhook: Genie transaction lookup failed" }, 401);
      }

      if (!txLookup.ok) {
        return jsonResponse({ error: "Unverified webhook: Genie transaction not found" }, 401);
      }

      const txLocalId = String(txLookup.data?.localId || "").trim();
      if (bookingId && txLocalId !== bookingId) {
        return jsonResponse({ error: "Unverified webhook: transaction localId mismatch" }, 401);
      }
      if (!bookingId && txLocalId) {
        bookingId = txLocalId;
        if (env?.DB) {
          bookingRow = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
        }
      }

      const txVerification = verifyGenieTransactionForBooking(txLookup.data, bookingId, bookingRow, env, {
        strict: true
      });
      if (!txVerification.verified) {
        return jsonResponse({ error: `Unverified webhook: ${txVerification.reason}` }, 401);
      }
      state = txVerification.state;
    } else if (canLookupTx) {
      // Signature already verified; optionally cross-check Genie source of truth when reachable
      try {
        const txLookup = await fetchGenieTransaction(env, apiKey, genieTxId);
        if (txLookup.ok && txLookup.data) {
          const txLocalId = String(txLookup.data.localId || "").trim();
          if (bookingId && txLocalId && txLocalId !== bookingId) {
            return jsonResponse({ error: "Webhook transaction localId mismatch" }, 401);
          }
          if (!bookingId && txLocalId) {
            bookingId = txLocalId;
            if (env?.DB) {
              bookingRow = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
            }
          }
          if (txLookup.data.state) {
            state = String(txLookup.data.state).toUpperCase().trim();
          }
          if (isConfirmedPaymentState(state) && bookingRow && txLookup.data.amount !== undefined) {
            const amountCheck = verifyGenieTransactionForBooking(txLookup.data, bookingId, bookingRow, env, {
              strict: false
            });
            if (!amountCheck.verified) {
              return jsonResponse({ error: `Webhook verification failed: ${amountCheck.reason}` }, 401);
            }
          }
        }
      } catch (verifyErr) {
        console.warn("Optional Genie API cross-check skipped:", verifyErr?.message || verifyErr);
      }
    }

    const isPaid = isConfirmedPaymentState(state);

    if (env?.DB && bookingId && bookingRow) {
      const shouldUpdate = isPaid || (state && bookingRow.status !== "CONFIRMED");
      if (shouldUpdate) {
        const nextStatus = isPaid ? "CONFIRMED" : state;
        await env.DB.prepare(
          `UPDATE bookings
           SET status = ?,
               genie_transaction_id = COALESCE(NULLIF(?, ''), genie_transaction_id),
               updated_at = ?
           WHERE booking_id = ?`
        )
          .bind(nextStatus, genieTxId, new Date().toISOString(), bookingId)
          .run();

        bookingRow = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || bookingRow;
      }
    }

    if (!isPaid) {
      return jsonResponse({
        ok: true,
        bookingId: bookingId || null,
        status: state || "UNKNOWN",
        emailChannel: "skipped-unpaid",
        note: "Transaction state is not CONFIRMED/PAID; no confirmed dispatch email sent."
      });
    }

    if (!bookingRow) {
      const genericResult = await dispatchGenericGenieAlert(env, payload, genieTxId || "GENIE-VERIFIED");
      return jsonResponse({
        ok: true,
        transactionId: genieTxId || null,
        bookingId: bookingId || null,
        dispatchedTo: genericResult.deliveredTo || adminEmail,
        emailChannel: genericResult.channel || "none",
        note:
          genericResult.note ||
          genericResult.error ||
          "Global webhook CONFIRMED transaction processed (no local booking record matched)."
      });
    }

    const booking = mapD1RowToBooking(bookingRow);
    if (genieTxId) {
      booking.genieTransactionId = genieTxId;
    }

    const dispatchResult = await dispatchConfirmedBookingNotifications(env, booking, {
      siteOrigin,
      forceResend: Boolean(payload.forceResend)
    });

    return jsonResponse(dispatchResult);
  } catch (err) {
    return jsonResponse({ error: err?.message || "Webhook processing failed" }, 500);
  }
}
