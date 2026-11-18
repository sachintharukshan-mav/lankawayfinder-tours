/**
 * Cloudflare Pages Function: POST /api/cancel-booking
 * - Validates CORS / same-origin request headers
 * - Verifies HMAC-SHA256 booking access signature (`id` + `sig`)
 * - Enforces split cancellation rules in Asia/Colombo (UTC+5:30):
 *     * Point-to-Point transfers: >= 24h before pickup -> 100% refund
 *     * Multi-Day charters (3-14d): >= 72h -> 100% refund; 24h–72h -> 50% refund
 * - Updates D1 `bookings.status` to `CANCELLED` with audit note
 */

import {
  getBookingTokenSecret,
  getPreviousBookingTokenSecret,
  verifyBookingTokenAny
} from "./_lib/booking-token.js";
import {
  computeCancellationRefundPolicy,
  dispatchCancelledBookingNotifications,
  isConfirmedPaymentState,
  mapD1RowToBooking,
  parseCancellationSummaryFromBooking
} from "./_lib/dispatch.js";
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
      const parsedSummary = parseCancellationSummaryFromBooking(row);
      return jsonResponse(
        {
          ok: true,
          alreadyCancelled: true,
          refundEligible: parsedSummary.refundPercent > 0,
          refundPercent: parsedSummary.refundPercent,
          refundLkr: parsedSummary.refundLkr,
          refundUsd: parsedSummary.refundUsd,
          over60Days: parsedSummary.over60Days,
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

    const policy = computeCancellationRefundPolicy(row);
    if (!policy.eligible) {
      return jsonError(policy.error, 400, allowedOrigin);
    }

    const nowIso = new Date().toISOString();
    const formattedLkr = Number(policy.refundLkr).toLocaleString("en-US");
    const tierNote = policy.tier === "multiday_24_72h" ? " • Multi-Day 24h-72h Tier" : "";
    const ageNote = policy.over60Days ? " • Paid >60 days ago (manual settlement required)" : "";
    const cancelTag = `[CANCELLED BY CUSTOMER (${nowIso})${
      cleanReason ? ` — Reason: ${cleanReason}` : ""
    } • ${policy.refundPercent}% Refund Eligible (LKR ${formattedLkr} / $${policy.refundUsd} USD)${tierNote}${ageNote}]`;
    const updatedNotes = existingNotes ? `${existingNotes}\n${cancelTag}` : cancelTag;

    const updateRes = await env.DB.prepare(
      `UPDATE bookings SET status = 'CANCELLED', special_notes = ?, updated_at = ? WHERE booking_id = ? AND status NOT IN ('CANCELLED', 'REFUNDED')`
    )
      .bind(updatedNotes, nowIso, bookingId)
      .run();

    if ((updateRes?.meta?.changes ?? 0) !== 1) {
      const latestRow =
        (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;
      const latestSummary = parseCancellationSummaryFromBooking(latestRow);
      return jsonResponse(
        {
          ok: true,
          alreadyCancelled: true,
          refundEligible: latestSummary.refundPercent > 0,
          refundPercent: latestSummary.refundPercent,
          refundLkr: latestSummary.refundLkr,
          refundUsd: latestSummary.refundUsd,
          over60Days: latestSummary.over60Days,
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
    const refundSummary = {
      refundPercent: policy.refundPercent,
      refundLkr: policy.refundLkr,
      refundUsd: policy.refundUsd,
      over60Days: policy.over60Days
    };
    let dispatchResult = null;
    try {
      const siteOrigin = new URL(request.url).origin || "https://lankawayfinder.tours";
      dispatchResult = await dispatchCancelledBookingNotifications(env, cancelledBooking, {
        reason: cleanReason,
        siteOrigin,
        refundSummary
      });
    } catch (dispatchErr) {
      console.warn("Automatic cancellation dispatch warning:", dispatchErr);
    }

    return jsonResponse(
      {
        ok: true,
        refundEligible: true,
        refundPercent: policy.refundPercent,
        refundLkr: policy.refundLkr,
        refundUsd: policy.refundUsd,
        refundTier: policy.tier,
        over60Days: policy.over60Days,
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
