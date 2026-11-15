/**
 * Cloudflare Pages Function: POST /api/cancel-booking
 * - Validates CORS / same-origin request headers
 * - Verifies HMAC-SHA256 booking access signature (`id` + `sig`)
 * - Enforces the 24-hour free cancellation policy (`pickup_date` / `pickup_time` in Asia/Colombo UTC+5:30)
 * - Updates D1 `bookings.status` to `CANCELLED` with audit note when >= 24h before pickup
 */

import {
  getBookingTokenSecret,
  getPreviousBookingTokenSecret,
  verifyBookingTokenAny
} from "./_lib/booking-token.js";
import { dispatchCancelledBookingNotifications, isConfirmedPaymentState, mapD1RowToBooking } from "./_lib/dispatch.js";
import { buildCorsHeaders, evaluateRequestCors } from "./_lib/google-maps.js";

function jsonResponse(data, status = 200, allowedOrigin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildCorsHeaders(allowedOrigin, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow"
    })
  });
}

function jsonError(error, status = 400, allowedOrigin = null) {
  return jsonResponse({ ok: false, error }, status, allowedOrigin);
}

/**
 * Parses a booking's scheduled pickup date & time in Asia/Colombo (UTC+05:30).
 */
function parsePickupTimestampMs(pickupDate, pickupTime) {
  const cleanDate = String(pickupDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return NaN;
  const rawTime = String(pickupTime || "09:00").trim();
  const cleanTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : "09:00";
  const ms = Date.parse(`${cleanDate}T${cleanTime}:00+05:30`);
  return Number.isFinite(ms) ? ms : NaN;
}

export async function onRequestOptions(context) {
  const cors = evaluateRequestCors(context.request);
  if (!cors.ok) {
    return jsonError("Forbidden origin.", 403);
  }
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(cors.allowedOrigin, {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    })
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cors = evaluateRequestCors(request);
  if (!cors.ok) {
    return jsonError("Forbidden origin.", 403);
  }
  const { allowedOrigin } = cors;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON request payload.", 400, allowedOrigin);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Request payload must be a JSON object.", 400, allowedOrigin);
  }

  const bookingId = String(body.id || body.bookingId || "").trim();
  const sig = String(body.sig || "").trim();
  const cleanReason = String(body.reason || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);

  if (!bookingId || !sig) {
    return jsonError("Invalid or missing booking access signature", 403, allowedOrigin);
  }

  const secret = getBookingTokenSecret(env);
  const previousSecret = getPreviousBookingTokenSecret(env);
  if (!secret || !env?.DB) {
    return jsonError("Booking cancellation service is temporarily unavailable", 503, allowedOrigin);
  }

  try {
    const row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
    const invoiceIdForVerify = row?.invoice_id || `INV-${bookingId}`;
    const validSig = await verifyBookingTokenAny(bookingId, invoiceIdForVerify, sig, secret, previousSecret);
    if (!row || !validSig) {
      return jsonError("Invalid or missing booking access signature", 403, allowedOrigin);
    }

    const upperStatus = String(row.status || "").toUpperCase().trim();
    const existingNotes = String(row.special_notes || "").trim();
    const isCustomerCancelled = /\[CANCELLED BY CUSTOMER/i.test(existingNotes);
    if (upperStatus === "REFUNDED" || (upperStatus === "CANCELLED" && isCustomerCancelled)) {
      return jsonResponse(
        {
          ok: true,
          alreadyCancelled: true,
          refundEligible: true,
          booking: mapD1RowToBooking(row)
        },
        200,
        allowedOrigin
      );
    }
    if (!isConfirmedPaymentState(upperStatus) && upperStatus !== "CONFIRMED_VOUCHER") {
      return jsonError(
        "Only confirmed paid bookings can be cancelled for a refund.",
        400,
        allowedOrigin
      );
    }

    const pickupMs = parsePickupTimestampMs(row.pickup_date, row.pickup_time);
    const hoursUntilPickup = Number.isFinite(pickupMs) ? (pickupMs - Date.now()) / 3600000 : NaN;
    if (!Number.isFinite(hoursUntilPickup) || hoursUntilPickup < 24) {
      return jsonError(
        "Online self-service cancellation is available up to 24 hours before pickup for a 100% full refund. Since your scheduled pickup is within 24 hours, please contact our 24/7 Chauffeur Dispatch Desk on WhatsApp (+94 77 405 2202) for immediate assistance.",
        400,
        allowedOrigin
      );
    }

    const nowIso = new Date().toISOString();
    const cancelTag = `[CANCELLED BY CUSTOMER (${nowIso})${
      cleanReason ? ` — Reason: ${cleanReason}` : ""
    } • 100% Full Refund Eligible]`;
    const updatedNotes = existingNotes ? `${existingNotes}\n${cancelTag}` : cancelTag;

    const updateRes = await env.DB.prepare(
      `UPDATE bookings SET status = 'CANCELLED', special_notes = ?, updated_at = ? WHERE booking_id = ? AND status NOT IN ('CANCELLED', 'REFUNDED')`
    )
      .bind(updatedNotes, nowIso, bookingId)
      .run();

    if ((updateRes?.meta?.changes ?? 0) !== 1) {
      const latestRow =
        (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
      return jsonResponse(
        {
          ok: true,
          alreadyCancelled: true,
          refundEligible: true,
          booking: mapD1RowToBooking(latestRow)
        },
        200,
        allowedOrigin
      );
    }

    const updatedRow =
      (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || {
        ...row,
        status: "CANCELLED",
        special_notes: updatedNotes,
        updated_at: nowIso
      };

    const cancelledBooking = mapD1RowToBooking(updatedRow);
    let dispatchResult = null;
    try {
      const siteOrigin = new URL(request.url).origin || "https://lankawayfinder.tours";
      dispatchResult = await dispatchCancelledBookingNotifications(env, cancelledBooking, {
        reason: cleanReason,
        siteOrigin
      });
    } catch (dispatchErr) {
      console.warn("Automatic cancellation dispatch warning:", dispatchErr);
    }

    return jsonResponse(
      {
        ok: true,
        refundEligible: true,
        autoDispatched: Boolean(dispatchResult?.deliveredToAdmin || dispatchResult?.customerEmailSent),
        emailDispatch: dispatchResult || null,
        booking: cancelledBooking
      },
      200,
      allowedOrigin
    );
  } catch (err) {
    console.error("Booking cancellation failed:", err);
    return jsonError("Unable to cancel booking right now. Please contact WhatsApp dispatch (+94 77 405 2202).", 500, allowedOrigin);
  }
}
