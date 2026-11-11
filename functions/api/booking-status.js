/**
 * Cloudflare Pages Function: GET /api/booking-status?id=LWF-2026-XXXXXX&sig=...
 * Fetches live booking & invoice status from Cloudflare D1 (`env.DB`),
 * gated by HMAC-SHA256 `sig` verification when a signing secret is configured.
 * If status is still PENDING_PAYMENT and a Dialog Genie transaction ID exists,
 * queries api.geniebiz.lk in real time, updates D1, and dispatches confirmed
 * notifications in-process via `_lib/dispatch.js`.
 */

import { getBookingTokenSecret, verifyBookingToken } from "./_lib/booking-token.js";
import {
  dispatchConfirmedBookingNotifications,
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

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";
  const bookingId = (url.searchParams.get("id") || "").trim();
  const sig = (url.searchParams.get("sig") || "").trim();

  if (!bookingId) {
    return jsonResponse({ error: "Missing booking id" }, 400);
  }

  if (!env?.DB) {
    return jsonResponse({ ok: false, note: "No D1 database bound or record not found" }, 404);
  }

  const secret = getBookingTokenSecret(env);
  if (secret && !sig) {
    return jsonResponse({ ok: false, error: "Invalid or missing booking access signature" }, 403);
  }

  try {
    let row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
    if (!row) {
      return jsonResponse({ ok: false, note: "Booking record not found" }, 404);
    }

    if (secret) {
      const validSig = await verifyBookingToken(bookingId, row.invoice_id, sig, secret);
      if (!validSig) {
        return jsonResponse({ ok: false, error: "Invalid or missing booking access signature" }, 403);
      }
    }

    // Live Dialog Genie verification if redirect beat the asynchronous webhook
    if (row.status === "PENDING_PAYMENT" && row.genie_transaction_id && env.GENIE_API_KEY) {
      try {
        const genieBaseHost = getGenieBaseHost(env);
        const txRes = await fetch(
          `${genieBaseHost}/public/v2/transactions/${encodeURIComponent(row.genie_transaction_id)}`,
          {
            headers: {
              Accept: "application/json",
              Authorization: env.GENIE_API_KEY.trim()
            }
          }
        );

        if (txRes.ok) {
          const txData = await txRes.json().catch(() => null);
          const liveState = String(txData?.state || "").toUpperCase().trim();

          if (isConfirmedPaymentState(liveState)) {
            const check = verifyGenieTransactionForBooking(txData, bookingId, row, env, { strict: false });
            if (check.verified) {
              await env.DB.prepare(`UPDATE bookings SET status = 'CONFIRMED', updated_at = ? WHERE booking_id = ?`)
                .bind(new Date().toISOString(), bookingId)
                .run();
              row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;

              if (!row.email_sent_at) {
                try {
                  await dispatchConfirmedBookingNotifications(env, mapD1RowToBooking(row), { siteOrigin });
                  row =
                    (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
                } catch (dispatchErr) {
                  console.warn("In-process confirmation dispatch failed:", dispatchErr);
                }
              }
            }
          } else if (liveState === "CANCELLED" || liveState === "FAILED" || liveState === "VOIDED") {
            await env.DB.prepare(`UPDATE bookings SET status = ?, updated_at = ? WHERE booking_id = ?`)
              .bind(liveState, new Date().toISOString(), bookingId)
              .run();
            row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
          }
        }
      } catch (syncErr) {
        console.warn("Genie live status sync skipped:", syncErr);
      }
    }

    return jsonResponse({
      ok: true,
      booking: mapD1RowToBooking(row)
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message }, 500);
  }
}
