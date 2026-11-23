/**
 * Cloudflare Pages Function: GET /api/booking-status?id=LWF-2026-XXXXXX&sig=...
 * Fetches live booking & invoice status from Cloudflare D1 (`env.DB`),
 * gated by HMAC-SHA256 `sig` verification when a signing secret is configured.
 * If status is still PENDING_PAYMENT and a Dialog Genie transaction ID exists,
 * queries api.geniebiz.lk in real time, updates D1, and dispatches confirmed
 * notifications in-process via `_lib/dispatch.js`.
 */

import {
  getBookingTokenSecret,
  getPreviousBookingTokenSecret,
  verifyBookingTokenAny
} from "./_lib/booking-token.js";
import {
  dispatchConfirmedBookingNotifications,
  getGenieBaseHost,
  isAwaitingPaymentState,
  isConfirmedPaymentState,
  isFailedOrCancelledPaymentState,
  mapD1RowToBooking,
  verifyGenieTransactionForBooking
} from "./_lib/dispatch.js";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow"
    }
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";
  const bookingId = (url.searchParams.get("id") || "").trim();
  const sig = (url.searchParams.get("sig") || "").trim();
  const forceEmail = url.searchParams.get("force_email") === "1";

  if (!bookingId) {
    return jsonResponse({ ok: false, error: "Missing booking id" }, 400);
  }

  if (!sig) {
    return jsonResponse({ ok: false, error: "Invalid or missing booking access signature" }, 403);
  }

  const secret = getBookingTokenSecret(env);
  const previousSecret = getPreviousBookingTokenSecret(env);
  if (!secret || !env?.DB) {
    return jsonResponse({ ok: false, error: "Booking verification service is temporarily unavailable" }, 503);
  }

  try {
    let row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
    // Always perform constant-work HMAC verification even when `row` is absent
    // so 403 status, response body, and timing do not reveal whether `bookingId` exists.
    const invoiceIdForVerify = row?.invoice_id || `INV-${bookingId}`;
    const validSig = await verifyBookingTokenAny(bookingId, invoiceIdForVerify, sig, secret, previousSecret);
    if (!row || !validSig) {
      return jsonResponse({ ok: false, error: "Invalid or missing booking access signature" }, 403);
    }

    let emailDispatch = null;

    // Live Dialog Genie verification if redirect beat the asynchronous webhook
    // (handles PENDING_PAYMENT as well as intermediate gateway states like QR_CODE_GENERATED)
    if (isAwaitingPaymentState(row.status) && row.genie_transaction_id && env.GENIE_API_KEY) {
      try {
        const genieBaseHost = getGenieBaseHost(env);
        const txRes = await fetch(
          `${genieBaseHost}/public/v2/transactions/${encodeURIComponent(row.genie_transaction_id)}`,
          {
            headers: {
              Accept: "application/json",
              Authorization: env.GENIE_API_KEY.trim()
            },
            signal: AbortSignal.timeout(8000)
          }
        );

        if (txRes.ok) {
          const txData = await txRes.json().catch(() => null);
          const liveState = String(txData?.state || "").toUpperCase().trim();

          if (isConfirmedPaymentState(liveState)) {
            const check = verifyGenieTransactionForBooking(txData, bookingId, row, env, { strict: false });
            if (check.verified) {
              await env.DB.prepare(
                `UPDATE bookings SET status = 'CONFIRMED', updated_at = ? WHERE booking_id = ? AND status = ?`
              )
                .bind(new Date().toISOString(), bookingId, row.status)
                .run();
              row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;

              if (!row.email_sent_at) {
                try {
                  emailDispatch = await dispatchConfirmedBookingNotifications(env, mapD1RowToBooking(row), {
                    siteOrigin
                  });
                  row =
                    (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
                } catch (dispatchErr) {
                  console.warn("In-process confirmation dispatch failed:", dispatchErr);
                }
              }
            }
          } else if (isFailedOrCancelledPaymentState(liveState)) {
            await env.DB.prepare(
              `UPDATE bookings SET status = ?, updated_at = ? WHERE booking_id = ? AND status = ?`
            )
              .bind(liveState, new Date().toISOString(), bookingId, row.status)
              .run();
            row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
          }
        }
      } catch (syncErr) {
        console.warn("Genie live status sync skipped:", syncErr);
      }
    }

    // Fallback automatic background dispatch (or explicit signed force_email) for a confirmed booking
    if (isConfirmedPaymentState(row.status) && (!row.email_sent_at || forceEmail)) {
      try {
        emailDispatch = await dispatchConfirmedBookingNotifications(env, mapD1RowToBooking(row), {
          siteOrigin,
          forceResend: forceEmail
        });
        row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
      } catch (dispatchErr) {
        console.warn("Automatic confirmation dispatch retry skipped:", dispatchErr);
      }
    }

    return jsonResponse({
      ok: true,
      booking: mapD1RowToBooking(row),
      ...(emailDispatch ? { emailDispatch } : {})
    });
  } catch (err) {
    console.error("Booking status lookup failed:", err);
    return jsonResponse({ ok: false, error: "Unable to verify booking status" }, 500);
  }
}
