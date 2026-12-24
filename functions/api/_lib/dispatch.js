/**
 * Shared booking confirmation, email/Telegram/Sheets dispatch, and
 * Dialog Genie transaction verification helpers for Cloudflare Pages Functions.
 */

import { getBookingTokenSecret, signBookingToken } from "./booking-token.js";

export const ADMIN_EMAIL_DEFAULT = "lankawayfinder@gmail.com";
export const SENDER_EMAIL_DEFAULT = "LankaWayfinder Bookings <bookings@lankawayfinder.tours>";

export function resolveAdminEmail(env) {
  const raw = String((env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT)
    .trim()
    .toLowerCase()
    .replace(/@gmailm\.com$/i, "@gmail.com");
  return isValidEmail(raw) ? raw : ADMIN_EMAIL_DEFAULT;
}

const PAID_GENIE_STATES = new Set(["CONFIRMED", "COMPLETED", "PAID", "CAPTURED", "SETTLED"]);
const FAILED_OR_CANCELLED_GENIE_STATES = new Set([
  "CANCELLED",
  "CANCELLED_BY_CUSTOMER",
  "REFUNDED",
  "FAILED",
  "VOIDED",
  "DECLINED",
  "EXPIRED"
]);

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isValidEmail(email) {
  const clean = String(email || "").trim();
  return clean.length > 0 && clean.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function isConfirmedPaymentState(rawState) {
  return PAID_GENIE_STATES.has(String(rawState || "").toUpperCase().trim());
}

export function isFailedOrCancelledPaymentState(rawState) {
  return FAILED_OR_CANCELLED_GENIE_STATES.has(String(rawState || "").toUpperCase().trim());
}

/**
 * Returns true for any non-terminal unpaid booking or gateway state
 * (e.g., PENDING_PAYMENT, VERIFYING, QR_CODE_GENERATED, INITIATED, PENDING, PROCESSING).
 */
export function isAwaitingPaymentState(rawState) {
  const upper = String(rawState || "").toUpperCase().trim();
  if (!upper) return true;
  if (isConfirmedPaymentState(upper) || upper === "CONFIRMED_VOUCHER") return false;
  if (isFailedOrCancelledPaymentState(upper)) return false;
  return true;
}

/**
 * Parses a booking's scheduled pickup date & time in Asia/Colombo (UTC+05:30).
 */
export function parseColomboPickupMs(pickupDate, pickupTime) {
  const cleanDate = String(pickupDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return NaN;
  const rawTime = String(pickupTime || "09:00").trim();
  const cleanTime = /^\d{2}:\d{2}/.test(rawTime) ? rawTime.slice(0, 5) : "09:00";
  const ms = Date.parse(`${cleanDate}T${cleanTime}:00+05:30`);
  return Number.isFinite(ms) ? ms : NaN;
}

/**
 * Computes cancellation refund eligibility using live LankaWayfinder business rules:
 * - Point-to-Point transfers: 100% refund when cancelled >= 24h before pickup
 * - Multi-Day charters: 100% refund >= 72h, 50% refund between 24h and < 72h before Day 1 pickup
 * - Within 24h: non-refundable online (requires WhatsApp dispatch assistance)
 * - Notes Dialog Genie's 60-day card reversal window when payment is > 60 days old
 */
export function computeCancellationRefundPolicy(record, nowMs = Date.now()) {
  const pickupDate = record?.pickup_date ?? record?.pickupDate;
  const pickupTime = record?.pickup_time ?? record?.pickupTime;
  const tripMode = String(record?.trip_mode ?? record?.tripMode ?? "transfer").toLowerCase().trim();
  const chargeLkr = Math.max(0, Math.round(Number(record?.charge_lkr ?? record?.chargeLkr ?? 0) || 0));
  const chargeUsd = Math.max(0, Math.round(Number(record?.charge_usd ?? record?.chargeUsd ?? 0) || 0));
  const createdAt = record?.created_at ?? record?.createdAt;

  const pickupMs = parseColomboPickupMs(pickupDate, pickupTime);
  const hoursUntilPickup = Number.isFinite(pickupMs) ? (pickupMs - nowMs) / 3600000 : NaN;
  const createdMs = createdAt ? Date.parse(String(createdAt)) : NaN;
  const paymentAgeDays = Number.isFinite(createdMs) ? (nowMs - createdMs) / 86400000 : 0;
  const over60Days = Number.isFinite(paymentAgeDays) && paymentAgeDays > 60;
  const isMultiDay = tripMode === "multiday";

  if (!Number.isFinite(hoursUntilPickup) || hoursUntilPickup < 24) {
    return {
      eligible: false,
      isMultiDay,
      hoursUntilPickup,
      refundPercent: 0,
      refundLkr: 0,
      refundUsd: 0,
      tier: isMultiDay ? "multiday_under_24h" : "transfer_under_24h",
      over60Days,
      error: isMultiDay
        ? "Online self-service cancellation for Multi-Day charters closes 24 hours before Day 1 pickup (100% refund >= 72h; 50% refund 24h–72h). Inside 24 hours, please contact our 24/7 Chauffeur Dispatch Desk on WhatsApp (+94 77 405 2202) for urgent or emergency assistance."
        : "Online self-service cancellation is available up to 24 hours before pickup for a 100% full refund. Since your scheduled pickup is within 24 hours, please contact our 24/7 Chauffeur Dispatch Desk on WhatsApp (+94 77 405 2202) for immediate assistance."
    };
  }

  if (isMultiDay && hoursUntilPickup < 72) {
    return {
      eligible: true,
      isMultiDay: true,
      hoursUntilPickup,
      refundPercent: 50,
      refundLkr: Math.round(chargeLkr * 0.5),
      refundUsd: Math.round(chargeUsd * 0.5),
      tier: "multiday_24_72h",
      over60Days,
      error: ""
    };
  }

  return {
    eligible: true,
    isMultiDay,
    hoursUntilPickup,
    refundPercent: 100,
    refundLkr: chargeLkr,
    refundUsd: chargeUsd,
    tier: isMultiDay ? "multiday_72h" : "transfer_24h",
    over60Days,
    error: ""
  };
}

/**
 * Extracts persisted cancellation refund tier/amounts from a booking's audit notes.
 */
export function parseCancellationSummaryFromBooking(record) {
  const notes = String(record?.special_notes ?? record?.specialNotes ?? "");
  const chargeLkr = Math.max(0, Math.round(Number(record?.charge_lkr ?? record?.chargeLkr ?? 0) || 0));
  const chargeUsd = Math.max(0, Math.round(Number(record?.charge_usd ?? record?.chargeUsd ?? 0) || 0));
  const pctMatch = notes.match(/\[CANCELLED BY CUSTOMER[^\]]*?(\d{1,3})%\s*(?:Full\s+)?Refund Eligible/i);
  const percent = pctMatch ? Math.min(100, Math.max(0, Number(pctMatch[1]))) : 100;
  const amtMatch = notes.match(/Refund Eligible\s*\(LKR\s*([\d,]+)\s*\/\s*\$(\d+(?:\.\d+)?)\s*USD/i);
  const refundLkr = amtMatch ? Number(amtMatch[1].replace(/,/g, "")) : Math.round((chargeLkr * percent) / 100);
  const refundUsd = amtMatch ? Math.round(Number(amtMatch[2])) : Math.round((chargeUsd * percent) / 100);
  const over60Days = />\s*60 days/i.test(notes);

  return {
    refundPercent: percent,
    refundLkr: Number.isFinite(refundLkr) ? refundLkr : chargeLkr,
    refundUsd: Number.isFinite(refundUsd) ? refundUsd : chargeUsd,
    over60Days
  };
}

export function getGenieBaseHost(env) {
  return env?.GENIE_ENV === "sandbox" ? "https://api.uat.geniebiz.lk" : "https://api.geniebiz.lk";
}

/**
 * Verifies a Dialog Genie transaction payload against local booking metadata.
 * When `strict` is true (public webhook without X-Signature), requires localId
 * and amount match whenever bookingId / bookingRow exist.
 */
export function verifyGenieTransactionForBooking(txData, bookingId, bookingRow, env, { strict = true } = {}) {
  if (!txData || typeof txData !== "object") {
    return { verified: false, reason: "Missing Genie transaction payload" };
  }

  const liveState = String(txData.state || "").toUpperCase().trim();
  if (!isConfirmedPaymentState(liveState)) {
    return { verified: false, state: liveState, reason: "Transaction is not in a paid state" };
  }

  const txLocalId = String(txData.localId || "").trim();
  if (bookingId) {
    if (strict && txLocalId !== bookingId) {
      return { verified: false, state: liveState, reason: "Transaction localId mismatch" };
    }
    if (!strict && txLocalId && txLocalId !== bookingId) {
      return { verified: false, state: liveState, reason: "Transaction localId mismatch" };
    }
  }

  if (bookingRow) {
    const txCurrency = String(txData.currency || env?.GENIE_CURRENCY || "LKR").toUpperCase().trim();
    const expectedAmount =
      txCurrency === "USD" ? Number(bookingRow.charge_usd) * 100 : Number(bookingRow.charge_lkr) * 100;
    const paidAmount = Number(txData.amount);

    if (strict) {
      if (!Number.isFinite(paidAmount) || !Number.isFinite(expectedAmount) || expectedAmount <= 0 || paidAmount < expectedAmount) {
        return { verified: false, state: liveState, reason: "Transaction amount below expected booking charge" };
      }
    } else if (txData.amount !== undefined && txData.amount !== null) {
      if (!Number.isFinite(paidAmount) || !Number.isFinite(expectedAmount) || paidAmount < expectedAmount) {
        return { verified: false, state: liveState, reason: "Transaction amount below expected booking charge" };
      }
    }
  }

  return { verified: true, state: liveState, localId: txLocalId || bookingId };
}

/**
 * Maps a D1 `bookings` row (snake_case) to the API/dispatch camelCase booking shape.
 */
export function mapD1RowToBooking(row) {
  if (!row) return null;
  return {
    bookingId: row.booking_id,
    invoiceId: row.invoice_id,
    status: row.status,
    paymentPlan: row.payment_plan,
    tripMode: row.trip_mode,
    originName: row.origin_name,
    destName: row.dest_name,
    waypointLabel: row.waypoint_label,
    tourDays: row.tour_days,
    vehicleTier: row.vehicle_tier,
    vehicleLabel: row.vehicle_label,
    distanceKm: row.distance_km,
    durationText: row.duration_text,
    totalUsd: row.total_usd,
    totalLkr: row.total_lkr,
    chargeUsd: row.charge_usd,
    chargeLkr: row.charge_lkr,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    pickupDate: row.pickup_date,
    pickupTime: row.pickup_time,
    isRoundTrip: Boolean(row.is_round_trip),
    returnDate: row.return_date || "",
    returnTime: row.return_time || "",
    flightNumber: row.flight_number || "",
    flightOrHotel: row.flight_or_hotel || "",
    dropoffDetail: row.dropoff_detail || row.dest_name || "",
    passengersSummary: row.passengers_summary,
    specialNotes: row.special_notes,
    genieTransactionId: row.genie_transaction_id,
    emailSentAt: row.email_sent_at || "",
    createdAt: row.created_at
  };
}

export async function postResendEmail(apiKey, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${String(apiKey || "").trim()}`
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/**
 * Sends an admin email via Resend using the configured verified sender,
 * falling back to `onboarding@resend.dev` and the sandbox account owner if unverified.
 */
export async function sendAdminEmailWithResendFallback({ apiKey, senderEmail, adminEmail, replyTo, subject, html }) {
  const targetAdmin = String(adminEmail || ADMIN_EMAIL_DEFAULT)
    .trim()
    .toLowerCase()
    .replace(/@gmailm\.com$/i, "@gmail.com");
  const recipients =
    targetAdmin === ADMIN_EMAIL_DEFAULT ? [ADMIN_EMAIL_DEFAULT] : [targetAdmin, ADMIN_EMAIL_DEFAULT];

  try {
    const primary = await postResendEmail(apiKey, {
      from: senderEmail,
      to: recipients,
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html
    });
    if (primary.ok) {
      return {
        ok: true,
        channel: "resend",
        deliveredTo: ADMIN_EMAIL_DEFAULT,
        deliveredDirectlyToAdmin: true,
        domainVerified: true,
        id: primary.data?.id || ""
      };
    }

    const onboardingSender = "LankaWayfinder Dispatch <onboarding@resend.dev>";
    const second = await postResendEmail(apiKey, {
      from: onboardingSender,
      to: [ADMIN_EMAIL_DEFAULT],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html
    });
    if (second.ok) {
      return {
        ok: true,
        channel: "resend-onboarding",
        deliveredTo: ADMIN_EMAIL_DEFAULT,
        deliveredDirectlyToAdmin: true,
        domainVerified: false,
        id: second.data?.id || ""
      };
    }

    const msg = String(second.data?.message || "");
    const ownerMatch = msg.match(/\(([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\)/);
    if (ownerMatch && ownerMatch[1] && ownerMatch[1].toLowerCase() !== ADMIN_EMAIL_DEFAULT.toLowerCase()) {
      const ownerEmail = ownerMatch[1];
      const third = await postResendEmail(apiKey, {
        from: onboardingSender,
        to: [ownerEmail],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html
      });
      if (third.ok) {
        console.warn(
          `Resend domain unverified; delivered copy to Resend sandbox owner (${ownerEmail}). Direct admin alert to ${ADMIN_EMAIL_DEFAULT} will proceed via FormSubmit.`
        );
        return {
          ok: true,
          channel: "resend-owner-fallback",
          deliveredTo: ownerEmail,
          deliveredDirectlyToAdmin: false,
          domainVerified: false,
          id: third.data?.id || "",
          note: "Delivered copy via Resend sandbox fallback; triggering direct admin alert to lankawayfinder@gmail.com."
        };
      }
    }

    console.warn("Resend delivery failed:", primary.status, second.status);
    return {
      ok: false,
      channel: "none",
      deliveredDirectlyToAdmin: false,
      error: `Resend HTTP ${second.status || primary.status}`
    };
  } catch (err) {
    console.warn("Resend request exception:", err?.message || err);
    return {
      ok: false,
      channel: "none",
      deliveredDirectlyToAdmin: false,
      error: "Resend request failed"
    };
  }
}

/**
 * Sends a customer-facing transactional email via the configured verified sender,
 * falling back to `onboarding@resend.dev` if domain verification is not yet active.
 */
async function sendCustomerEmailWithOnboardingFallback({
  apiKey,
  senderEmail,
  adminEmail,
  toEmail,
  subject,
  html,
  label = "Customer email"
}) {
  try {
    let res = await postResendEmail(apiKey, {
      from: senderEmail,
      to: [toEmail],
      reply_to: adminEmail,
      subject,
      html
    });
    if (!res.ok) {
      res = await postResendEmail(apiKey, {
        from: "LankaWayfinder Bookings <onboarding@resend.dev>",
        to: [toEmail],
        reply_to: adminEmail,
        subject,
        html
      });
    }
    if (res.ok) {
      return { sent: true, error: "" };
    }
    console.warn(`${label} failed:`, res.status, res.data?.message);
    return { sent: false, error: `${label} HTTP ${res.status}` };
  } catch (err) {
    console.warn(`${label} exception:`, err?.message || err);
    return { sent: false, error: `${label} request failed` };
  }
}

/**
 * Fallback email dispatch via FormSubmit AJAX API.
 */
export async function sendFormSubmitAjax({
  adminEmail,
  formSubmitEndpoint,
  siteOrigin = "https://lankawayfinder.tours",
  refererPath = "/",
  payload
}) {
  try {
    const cleanAdmin = String(adminEmail || ADMIN_EMAIL_DEFAULT)
      .trim()
      .toLowerCase()
      .replace(/@gmailm\.com$/i, "@gmail.com");
    const fsTarget = formSubmitEndpoint || encodeURIComponent(cleanAdmin);
    const cleanOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(String(siteOrigin || "").trim())
      ? "https://lankawayfinder.tours"
      : String(siteOrigin || "https://lankawayfinder.tours").replace(/\/+$/, "");
    const fsRes = await fetch(`https://formsubmit.co/ajax/${fsTarget}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Origin: cleanOrigin,
        Referer: `${cleanOrigin}${refererPath}`,
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000)
    });
    const fsData = await fsRes.json().catch(() => null);
    if (fsRes.ok && (fsData?.success === "true" || fsData?.success === true)) {
      return { ok: true, channel: "formsubmit-auto", deliveredTo: cleanAdmin };
    }
    return {
      ok: false,
      channel: "none",
      error: fsData?.message ? `FormSubmit: ${fsData.message}` : `FormSubmit HTTP ${fsRes.status}`
    };
  } catch (err) {
    console.warn("FormSubmit fallback exception:", err?.message || err);
    return {
      ok: false,
      channel: "none",
      error: "FormSubmit fallback failed"
    };
  }
}

function buildCompactSignedInvoiceUrl(b, siteOrigin, invoiceSig, flightNo) {
  const params = new URLSearchParams({
    id: b.bookingId,
    inv: b.invoiceId || `INV-${b.bookingId}`
  });
  if (flightNo) params.set("flightNo", flightNo);
  if (invoiceSig) params.set("sig", invoiceSig);
  return `${siteOrigin}/booking-confirmation/?${params.toString()}`;
}

function buildCustomerInvoiceUrl(b, siteOrigin, invoiceSig, _hasD1) {
  const params = new URLSearchParams({
    id: b.bookingId,
    inv: b.invoiceId || `INV-${b.bookingId}`,
    status: "PAID"
  });
  if (invoiceSig) params.set("sig", invoiceSig);
  return `${siteOrigin}/booking-confirmation/?${params.toString()}`;
}

const NON_FLIGHT_PLACEHOLDER_RE =
  /^(multi-?day\s+tour|hotel\s+pickup\s*\(no\s+flight\)|airport\s+drop-?off\s*\(no\s+flight\)|no\s+flight|standard\s+pickup|not\s+specified|none|n\/a|-|—)$/i;
const FLIGHT_TBA_RE = /^flight\s+tba\b/i;
const AIRPORT_HOTEL_EXCLUSION_RE =
  /\b(hotel|hotels|resort|resorts|villa|villas|residence|residences|inn|guest|transit|hostel|lodge|apartments|apartment|bungalow|homestay|motel|suites|retreat|beach|negombo|seeduwa|minuwangoda)\b/i;

function isNonFlightPlaceholder(val) {
  const s = String(val || "").trim();
  return !s || NON_FLIGHT_PLACEHOLDER_RE.test(s);
}

function hasTrackableFlightCode(val) {
  const s = String(val || "").trim();
  return Boolean(s) && !NON_FLIGHT_PLACEHOLDER_RE.test(s) && !FLIGHT_TBA_RE.test(s);
}

function isCmbAirportPickupLocation(originName, pickupDetail) {
  const originStr = String(originName || "").trim();
  if (originStr && AIRPORT_HOTEL_EXCLUSION_RE.test(originStr)) {
    return false;
  }
  if (/(?:bandaranaike|\bcmb\b|\bbia\b|colombo\s+(?:int'?l\s+|international\s+)?airport)/i.test(originStr)) {
    return true;
  }
  const detailStr = String(pickupDetail || "").trim();
  if (detailStr && !AIRPORT_HOTEL_EXCLUSION_RE.test(detailStr)) {
    return /bia\s+arrival\s+lounge|bandaranaike|\bcmb\b\s+(?:international\s+)?arrivals/i.test(detailStr);
  }
  return false;
}

function extractMultidayMapWaypoints(b) {
  const rawNotes = String(b.specialNotes || "");
  const stops = [];
  for (const rawLine of rawNotes.split(/\r?\n/)) {
    const m = rawLine.trim().match(/^Day\s+\d+\s+\(\d{4}-\d{2}-\d{2}\):\s*(.+)$/i);
    if (!m) continue;
    const stop = m[1].trim();
    if (!stop) continue;
    if (stops.length === 0 || stops[stops.length - 1].toLowerCase() !== stop.toLowerCase()) {
      stops.push(stop);
    }
  }
  const originLow = String(b.originName || "").trim().toLowerCase();
  const destLow = String(b.destName || "").trim().toLowerCase();
  if (stops.length > 0 && stops[0].toLowerCase() === originLow) {
    stops.shift();
  }
  if (stops.length > 0 && stops[stops.length - 1].toLowerCase() === destLow) {
    stops.pop();
  }
  return stops.slice(0, 9);
}

function buildAdminDispatchEmailHtml(b, siteOrigin, invoiceSig) {
  const cleanPhoneDigits = String(b.customerPhone || "").replace(/[^\d]/g, "");
  const rawFlightNo = String(b.flightNumber || "").trim();
  const flightNo = rawFlightNo || "Not specified";
  const pickupTerminalOrHotel = b.flightOrHotel || b.originName || "BIA Arrival Lounge — Meet & Greet";
  const isCmbAirportPickup = isCmbAirportPickupLocation(b.originName, pickupTerminalOrHotel);
  const trackableFlight = hasTrackableFlightCode(rawFlightNo);
  const showFlightDetails = isCmbAirportPickup || trackableFlight;
  const displayFlightLabel = isNonFlightPlaceholder(rawFlightNo)
    ? isCmbAirportPickup
      ? "Flight TBA (Meet at Arrivals)"
      : "Hotel / Private Pickup (No Flight)"
    : rawFlightNo;
  const dropoffHotelOrAddress = b.dropoffDetail || b.destName || "Standard Drop-off";
  const isMultiDay = b.tripMode === "multiday";
  const returnInfo =
    !isMultiDay && b.isRoundTrip && b.returnDate
      ? `${b.returnDate} at ${b.returnTime || "12:00"} (10% Round-Trip Applied)`
      : "";
  const tourEndDate =
    isMultiDay && b.returnDate
      ? b.returnTime
        ? `${b.returnDate} (Target Drop-off: ${b.returnTime})`
        : b.returnDate
      : "";

  const waCustomerLink = `https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(
    `Hi ${b.customerName}! Thank you for your confirmed booking (${b.bookingId}) with LankaWayfinder.\n\n` +
      (showFlightDetails ? `✈️ Flight Number: ${displayFlightLabel}\n` : "") +
      `📍 Pickup: ${b.originName} (${pickupTerminalOrHotel})\n` +
      `🏁 Drop-off: ${b.destName} (${dropoffHotelOrAddress})\n` +
      `📅 Date & Time: ${b.pickupDate} at ${b.pickupTime}\n` +
      (returnInfo ? `🔁 Return Pickup: ${returnInfo}\n` : tourEndDate ? `🏁 Tour End Date: ${tourEndDate}\n` : "") +
      `🚘 Vehicle: ${b.vehicleLabel} (${b.passengersSummary})\n\n` +
      (isCmbAirportPickup
        ? `Our licensed chauffeur will track your flight (${displayFlightLabel}) and meet and greet you inside the BIA Arrival Lounge with a LankaWayfinder paging board bearing your name.`
        : `Our licensed chauffeur will meet you at ${pickupTerminalOrHotel} at ${b.pickupTime}.`)
  )}`;

  const mdWaypoints = isMultiDay ? extractMultidayMapWaypoints(b) : [];
  const waypointsQuery =
    mdWaypoints.length > 0
      ? `&waypoints=${encodeURIComponent(mdWaypoints.map((w) => `${w}, Sri Lanka`).join("|"))}`
      : "";
  const gmapsRouteUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    b.originName + ", Sri Lanka"
  )}&destination=${encodeURIComponent(b.destName + ", Sri Lanka")}${waypointsQuery}&travelmode=driving`;

  const flightTrackUrl = `https://www.google.com/search?q=${encodeURIComponent("flight " + rawFlightNo + " live status")}`;
  const invoiceLink = buildCompactSignedInvoiceUrl(b, siteOrigin, invoiceSig, trackableFlight ? rawFlightNo : "");

  const balanceUsd = Math.max(0, Number(b.totalUsd) - Number(b.chargeUsd));
  const balanceLkr = Math.max(0, Number(b.totalLkr) - Number(b.chargeLkr));

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;border:2px solid #16252B;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:20px 24px;">
      <div style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;letter-spacing:0.06em;">
        LankaWayfinder Chauffeur Dispatch Desk • Confirmed Payment
      </div>
      <h2 style="margin:6px 0 0 0;font-size:22px;color:#FFFFFF;">
        New Confirmed Booking: ${escapeHtml(b.bookingId)}
      </h2>
      <p style="margin:4px 0 0 0;font-size:14px;color:#CBD5E1;">
        Invoice: <strong>${escapeHtml(b.invoiceId)}</strong>${
          showFlightDetails ? ` • Flight: <strong style="color:#F3B755;">${escapeHtml(displayFlightLabel)}</strong>` : ""
        } • Gateway Ref: <strong>${escapeHtml(b.genieTransactionId || "VERIFIED")}</strong>
      </p>
    </div>

    <div style="padding:24px;">
      ${
        showFlightDetails
          ? `<div style="background:#FEF3C7;border:1.5px solid #F59E0B;border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:#92400E;text-transform:uppercase;letter-spacing:0.05em;">
            ✈️ Airport Meet &amp; Greet Flight Tracking
          </div>
          <div style="font-size:18px;font-weight:800;color:#16252B;margin-top:2px;">
            Flight Number: ${escapeHtml(displayFlightLabel)}
          </div>
        </div>
        ${
          trackableFlight
            ? `<a href="${flightTrackUrl}" style="background:#16252B;color:#F3B755;text-decoration:none;padding:7px 12px;border-radius:6px;font-size:12px;font-weight:700;">
          Track Flight Live &rarr;
        </a>`
            : ""
        }
      </div>`
          : ""
      }

      <div style="background:#EAF6EE;border:1px solid #0E6A3B;border-radius:8px;padding:14px 16px;margin-bottom:20px;">
        <div style="font-size:13px;font-weight:800;color:#0E6A3B;text-transform:uppercase;">
          Payment Status: ${b.paymentPlan === "deposit25" ? "25% Deposit Paid Online" : "100% Paid in Full Online"}
        </div>
        <div style="font-size:18px;font-weight:800;color:#16252B;margin-top:4px;">
          Paid Online: LKR ${Number(b.chargeLkr).toLocaleString()} (~$${escapeHtml(b.chargeUsd)} USD)
        </div>
        <div style="font-size:13px;color:#364952;margin-top:4px;">
          Total Trip Fare: LKR ${Number(b.totalLkr).toLocaleString()} ($${escapeHtml(b.totalUsd)} USD) •
          <strong>Balance Due on Arrival: ${balanceUsd > 0 ? `$${balanceUsd} USD (LKR ${balanceLkr.toLocaleString()})` : "$0 (PAID IN FULL)"}</strong>
        </div>
      </div>

      <h3 style="font-size:15px;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #E2DFD9;padding-bottom:6px;margin:0 0 12px 0;">
        1. Customer Contact &amp; ${isCmbAirportPickup ? "Airport Paging Sign" : "Lead Passenger"}
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">${isCmbAirportPickup ? "Paging Sign Name:" : "Lead Passenger:"}</td><td style="padding:5px 0;font-weight:800;font-size:15px;">${escapeHtml(b.customerName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Customer Email:</td><td style="padding:5px 0;"><a href="mailto:${escapeHtml(b.customerEmail)}" style="color:#0B57D0;font-weight:600;">${escapeHtml(b.customerEmail)}</a></td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">WhatsApp / Phone:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerPhone)} &nbsp; <a href="${waCustomerLink}" style="background:#10B981;color:#FFFFFF;text-decoration:none;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;">Open Chat in WhatsApp &rarr;</a></td></tr>
      </table>

      <h3 style="font-size:15px;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #E2DFD9;padding-bottom:6px;margin:0 0 12px 0;">
        2. ${showFlightDetails ? "Flight, " : ""}Pickup, Drop-off &amp; Vehicle Details
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Service Mode:</td><td style="padding:5px 0;font-weight:700;">${b.tripMode === "multiday" ? `${escapeHtml(b.tourDays)}-Day Private Chauffeur Tour (Vehicle + Driver Only)` : "Point-to-Point Private Airport Transfer"}</td></tr>
        ${
          showFlightDetails
            ? `<tr><td style="padding:5px 0;color:#5C6B73;">✈️ Flight Number:</td><td style="padding:5px 0;font-weight:800;color:#92400E;font-size:15px;">${escapeHtml(displayFlightLabel)}</td></tr>`
            : `<tr><td style="padding:5px 0;color:#5C6B73;">Pickup Type:</td><td style="padding:5px 0;font-weight:700;">Hotel / Private Pickup (No Airport Flight)</td></tr>`
        }
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Terminal / Hotel:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(pickupTerminalOrHotel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Hotel / Villa:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(dropoffHotelOrAddress)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">${isMultiDay ? "Tour Circuit:" : "Stopover / Addon:"}</td><td style="padding:5px 0;">${escapeHtml(b.waypointLabel || (isMultiDay ? "Custom Multi-Day Circuit" : "Direct Express Transfer"))}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
        ${
          returnInfo
            ? `<tr><td style="padding:5px 0;color:#5C6B73;">Return Pickup:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(returnInfo)}</td></tr>`
            : tourEndDate
            ? `<tr><td style="padding:5px 0;color:#5C6B73;">Tour End Date:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(tourEndDate)}</td></tr>`
            : ""
        }
        <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Category:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Passengers &amp; Bags:</td><td style="padding:5px 0;">${escapeHtml(b.passengersSummary)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Est. Distance:</td><td style="padding:5px 0;">${escapeHtml(b.distanceKm)} km (${escapeHtml(b.durationText)})</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;vertical-align:top;">Special Instructions:</td><td style="padding:5px 0;white-space:pre-line;">${escapeHtml(b.specialNotes || "None")}</td></tr>
      </table>

      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px;">
        <a href="${waCustomerLink}" style="background:#0E6A3B;color:#FFFFFF;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;">
          Message Customer on WhatsApp
        </a>
        <a href="${gmapsRouteUrl}" style="background:#16252B;color:#F3B755;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;">
          Open Route in Google Maps
        </a>
        <a href="${escapeHtml(invoiceLink)}" style="background:#F3EFEA;color:#16252B;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;border:1px solid #C8C4BC;">
          View Customer Invoice
        </a>
      </div>
    </div>
  </div>`;
}

function buildCustomerInvoiceEmailHtml(b, siteOrigin, invoiceSig, hasD1) {
  const balanceUsd = Math.max(0, Number(b.totalUsd) - Number(b.chargeUsd));
  const balanceLkr = Math.max(0, Number(b.totalLkr) - Number(b.chargeLkr));
  const rawFlightNo = String(b.flightNumber || "").trim();
  const pickupTerminalOrHotel = b.flightOrHotel || b.originName || "BIA Arrival Lounge — Meet & Greet";
  const isCmbAirportPickup = isCmbAirportPickupLocation(b.originName, pickupTerminalOrHotel);
  const trackableFlight = hasTrackableFlightCode(rawFlightNo);
  const showFlightDetails = isCmbAirportPickup || trackableFlight;
  const displayFlightLabel = isNonFlightPlaceholder(rawFlightNo)
    ? isCmbAirportPickup
      ? "Flight TBA (Meet at Arrivals)"
      : "Hotel Pickup"
    : rawFlightNo;
  const dropoffHotelOrAddress = b.dropoffDetail || b.destName || "Standard Drop-off";
  const isMultiDay = b.tripMode === "multiday";
  const returnInfo =
    !isMultiDay && b.isRoundTrip && b.returnDate ? `${b.returnDate} at ${b.returnTime || "12:00"} (10% Round-Trip Applied)` : "";
  const tourEndDate =
    isMultiDay && b.returnDate
      ? b.returnTime
        ? `${b.returnDate} (Target Drop-off: ${b.returnTime})`
        : b.returnDate
      : "";

  const invoiceLink = buildCustomerInvoiceUrl(b, siteOrigin, invoiceSig, hasD1);

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;border:1px solid #DCD8D0;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:24px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div>
          <span style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;letter-spacing:0.06em;">
            LankaWayfinder.tours • Official Paid Tax Invoice &amp; Voucher
          </span>
          <h2 style="margin:6px 0 0 0;font-size:22px;color:#FFFFFF;">
            Invoice ${escapeHtml(b.invoiceId)}
          </h2>
        </div>
        <span style="background:#0E6A3B;color:#FFFFFF;font-size:12px;font-weight:800;padding:6px 12px;border-radius:999px;text-transform:uppercase;">
          Confirmed &amp; Verified
        </span>
      </div>
    </div>

    <div style="padding:24px;">
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:#364952;">
        Dear <strong>${escapeHtml(b.customerName)}</strong>,<br/>
        Thank you for booking your private vehicle and licensed chauffeur with <strong>LankaWayfinder</strong>. Below is your official invoice and ${isCmbAirportPickup ? "airport dispatch" : "chauffeur dispatch"} voucher.
      </p>

      <div style="background:#FAF8F5;border:1px solid #E2DFD9;border-radius:10px;padding:16px;margin-bottom:20px;">
        <table style="width:100%;font-size:14px;border-collapse:collapse;">
          <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Booking Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.bookingId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Invoice Number:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.invoiceId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Dialog Genie Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.genieTransactionId || "CONFIRMED")}</td></tr>
          ${
            showFlightDetails
              ? `<tr><td style="padding:5px 0;color:#5C6B73;">✈️ Flight Number:</td><td style="padding:5px 0;font-weight:800;color:#92400E;">${escapeHtml(displayFlightLabel)}</td></tr>`
              : ""
          }
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)} (${escapeHtml(pickupTerminalOrHotel)})</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Destination:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)} (${escapeHtml(dropoffHotelOrAddress)})</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
          ${
            returnInfo
              ? `<tr><td style="padding:5px 0;color:#5C6B73;">Return Pickup:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(returnInfo)}</td></tr>`
              : tourEndDate
              ? `<tr><td style="padding:5px 0;color:#5C6B73;">Tour End Date:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(tourEndDate)}</td></tr>`
              : ""
          }
          ${
            isMultiDay
              ? `<tr><td style="padding:5px 0;color:#5C6B73;">Tour Circuit:</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(b.waypointLabel || "Custom Multi-Day Circuit")}</td></tr>` +
                (b.specialNotes
                  ? `<tr><td style="padding:5px 0;color:#5C6B73;vertical-align:top;">Special Instructions:</td><td style="padding:5px 0;white-space:pre-line;">${escapeHtml(b.specialNotes)}</td></tr>`
                  : "")
              : ""
          }
          <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Category:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)} (${isMultiDay ? "Strictly Vehicle + Driver Only" : "Private Point-to-Point Transfer"})</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Included in Price:</td><td style="padding:5px 0;color:#0E6A3B;font-weight:600;">${
            isMultiDay
              ? "Fuel, Driver's Food &amp; Accommodation, Expressway Tolls, and Vehicle Parking Charges"
              : "Private AC Vehicle, Licensed Chauffeur, Route Fuel, Expressway Tolls &amp; Airport/Vehicle Parking"
          }</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Not Included:</td><td style="padding:5px 0;color:#5C6B73;">${
            isMultiDay
              ? "Anything else (your hotels, meals, entry tickets, safaris, train tickets, or tips)"
              : "Unbooked sightseeing detours, extra stops beyond one 15-min comfort break, or optional tips"
          }</td></tr>
        </table>
      </div>

      ${
        isCmbAirportPickup
          ? `<div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:10px;padding:14px 16px;margin-bottom:20px;font-size:13px;line-height:1.55;color:#78350F;">
        <div style="font-size:13px;font-weight:800;color:#92400E;margin-bottom:4px;">
          📍 Where to Meet Your Driver: BIA Arrival Lounge (Colombo Airport)
        </div>
        After clearing immigration, baggage claim, and customs, walk directly into the <strong>BIA Arrival Lounge</strong>. Your licensed chauffeur will meet and greet you inside holding a <strong>LankaWayfinder paging board</strong> bearing your name (<strong>${escapeHtml(b.customerName)}</strong>). Includes <strong>90 minutes complimentary waiting time</strong> from actual flight touchdown. Connect to free BIA Wi-Fi and WhatsApp our 24/7 Dispatch Desk at <strong>+94 77 405 2202</strong> anytime if you need help locating your driver.
      </div>`
          : ""
      }

      <table style="width:100%;font-size:14px;border-collapse:collapse;border-top:2px solid #16252B;padding-top:12px;margin-bottom:20px;">
        <tr>
          <td style="padding:8px 0;color:#364952;">Total All-Inclusive Charter Fare:</td>
          <td style="padding:8px 0;text-align:right;font-weight:700;">$${escapeHtml(b.totalUsd)}.00 USD (LKR ${Number(b.totalLkr).toLocaleString()})</td>
        </tr>
        <tr>
          <td style="padding:8px 0;color:#0E6A3B;font-weight:700;">Amount Paid Online (Dialog Genie IPG):</td>
          <td style="padding:8px 0;text-align:right;font-weight:800;color:#0E6A3B;">LKR ${Number(b.chargeLkr).toLocaleString()} (~$${escapeHtml(b.chargeUsd)}.00 USD)</td>
        </tr>
        <tr style="border-top:1px solid #E2DFD9;">
          <td style="padding:10px 0;font-weight:800;">Remaining Balance Due on Arrival:</td>
          <td style="padding:10px 0;text-align:right;font-weight:800;color:#16252B;">
            ${balanceUsd > 0 ? `$${balanceUsd}.00 USD (LKR ${balanceLkr.toLocaleString()})` : "$0.00 (PAID IN FULL)"}
          </td>
        </tr>
      </table>

      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px;">
        <a href="${escapeHtml(invoiceLink)}" style="background:#DC8B19;color:#16252B;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:800;font-size:14px;">
          View / Download Printable PDF Invoice &rarr;
        </a>
        <a href="https://wa.me/94774052202?text=${encodeURIComponent(
          `Hi LankaWayfinder Dispatch, here is my confirmed booking voucher ${b.bookingId} (${showFlightDetails ? `Flight: ${displayFlightLabel} • ` : ""}${b.originName} to ${b.destName} on ${b.pickupDate} at ${b.pickupTime}).`
        )}" style="background:#16252B;color:#FFFFFF;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700;font-size:14px;">
          WhatsApp Chauffeur Desk (+94 77 405 2202)
        </a>
      </div>

      <div style="background:#FAF8F5;border:1px solid #E2DFD9;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:12px;line-height:1.55;color:#364952;">
        <strong>Cancellation, Waiting &amp; Payment Security Terms:</strong>
        <ul style="margin:6px 0 0 18px;padding:0;">
          <li><strong>Cancellation &amp; Refunds:</strong> ${
            isMultiDay
              ? "Multi-Day charters allow 100% refund up to 72 hours before Day 1 pickup, 50% refund between 24h–72h, and are non-refundable within 24h or for unused days ending early."
              : "Point-to-Point transfers allow 100% free refund up to 24 hours before pickup (non-refundable within 24h; free time shift for notified flight delays)."
          }</li>
          <li><strong>${isMultiDay ? "Mileage, Duty Hours &amp; Remote Drop-Offs" : "Direct Point-to-Point Route"}:</strong> ${
            isMultiDay
              ? "Prepaid mileage (110 km/day pooled or mapped route if longer) is the exact pickup-to-dropoff odometer limit verified by Day 1 &amp; final odometer photo. Standard driver duty covers up to 12 hours/day ($5/hr or LKR 1,500/hr overtime subject to safety rest). Unbooked drop-offs &gt;160 km from Katunayake require dispatch approval and incur odometer excess plus return-to-Katunayake mileage."
              : "Covers direct point-to-point transport with one 15-minute refreshment stop. Sightseeing detours or extended waiting stops require prior dispatch approval and are billed separately."
          }</li>
          <li><strong>Waiting &amp; No-Show:</strong> 90 minutes free after flight touchdown at CMB Arrivals; 30 minutes at hotels/stations. Absence without contacting Dispatch counts as a No-Show (non-refundable).</li>
          <li><strong>IPG Reversal &amp; Security:</strong> Paid via TLS/256-bit SSL encrypted Dialog Genie Business IPG (LKR). Refunds return to your original card/account only (no cash refunds) within <strong>5–7 working days</strong> for payments within 60 days (<a href="${escapeHtml(siteOrigin)}/terms-and-conditions/" style="color:#8A4F04;">Full Terms &amp; Conditions</a>).</li>
          <li><strong>Merchant Details:</strong> LankaWayfinder.tours • Domicile: Democratic Socialist Republic of Sri Lanka • Dispatch: lankawayfinder@gmail.com • +94 77 405 2202</li>
        </ul>
      </div>

      <p style="font-size:12px;color:#5C6B73;margin:0;line-height:1.5;">
        Need to update your flight number or pickup time? Reply directly to this email (<a href="mailto:lankawayfinder@gmail.com">lankawayfinder@gmail.com</a>) or message our 24/7 Dispatch Desk on WhatsApp at <strong>+94 77 405 2202</strong>.
      </p>
    </div>
  </div>`;
}

function buildGenericPaymentAlertHtml(payload, genieTxId) {
  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;border:2px solid #16252B;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:18px 22px;">
      <div style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;">Dialog Genie Global Webhook • Confirmed Payment</div>
      <h2 style="margin:6px 0 0 0;font-size:20px;">Payment Received: ${escapeHtml(payload.amountFormatted || `${payload.currency || "LKR"} ${(Number(payload.amountFractional) || Number(payload.amount || 0) / 100)}`)}</h2>
    </div>
    <div style="padding:20px 22px;font-size:14px;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:160px;">Transaction ID:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(genieTxId)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Local / Booking Ref:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(payload.localId || payload.customerReference || "Payment Link / POS")}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Method / Provider:</td><td style="padding:5px 0;">${escapeHtml(payload.provider || "Dialog Genie IPG")}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">State:</td><td style="padding:5px 0;font-weight:800;color:#0E6A3B;">${escapeHtml(payload.state || "CONFIRMED")}</td></tr>
      </table>
    </div>
  </div>`;
}

async function sendTelegramNotification(env, booking, flightNo, returnInfo, tourEndDate = "") {
  if (!env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID) return;

  try {
    const cleanPhone = String(booking.customerPhone || "").replace(/[^\d]/g, "");
    const showTgFlight =
      hasTrackableFlightCode(flightNo) ||
      isCmbAirportPickupLocation(booking.originName, booking.flightOrHotel);
    const tgText =
      `✅ <b>CONFIRMED BOOKING ${escapeHtml(booking.bookingId)}</b>\n` +
      `🧾 Invoice: <code>${escapeHtml(booking.invoiceId)}</code>\n` +
      (showTgFlight ? `✈️ <b>Flight Number: ${escapeHtml(flightNo)}</b>\n` : "") +
      `💳 Paid: <b>LKR ${Number(booking.chargeLkr).toLocaleString()} (~$${escapeHtml(booking.chargeUsd)} USD)</b>\n` +
      `👤 Customer: <b>${escapeHtml(booking.customerName)}</b>\n` +
      `📱 WhatsApp: ${escapeHtml(booking.customerPhone)}` +
      (cleanPhone ? ` (<a href="https://wa.me/${cleanPhone}">Open Chat</a>)` : "") +
      `\n📧 Email: ${escapeHtml(booking.customerEmail)}\n` +
      `📍 Pickup: <b>${escapeHtml(booking.originName)}</b> (${escapeHtml(booking.flightOrHotel || "Terminal")})\n` +
      `🏁 Drop-off: <b>${escapeHtml(booking.destName)}</b> (${escapeHtml(booking.dropoffDetail || booking.destName)})\n` +
      `📅 Date &amp; Time: <b>${escapeHtml(booking.pickupDate)} at ${escapeHtml(booking.pickupTime)}</b>\n` +
      (returnInfo
        ? `🔁 Return: <b>${escapeHtml(returnInfo)}</b>\n`
        : tourEndDate
        ? `🏁 Tour End Date: <b>${escapeHtml(tourEndDate)}</b>\n`
        : "") +
      (booking.tripMode === "multiday" && booking.waypointLabel
        ? `🗺️ Tour Circuit: <b>${escapeHtml(booking.waypointLabel)}</b>\n`
        : "") +
      `🚘 Vehicle: <b>${escapeHtml(booking.vehicleLabel)}</b> (${escapeHtml(booking.passengersSummary)})`;

    const tgRes = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text: tgText,
        parse_mode: "HTML"
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!tgRes.ok) {
      const errBody = await tgRes.text().catch(() => "");
      console.warn(`Telegram notification HTTP ${tgRes.status}:`, errBody);
    }
  } catch (tgErr) {
    console.warn("Telegram notification error:", tgErr?.message || tgErr);
  }
}

async function syncGoogleSheet(env, booking) {
  if (!env?.GOOGLE_SHEET_WEBHOOK_URL) return;
  try {
    const res = await fetch(env.GOOGLE_SHEET_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(booking),
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) {
      console.warn(`Google Sheet webhook HTTP ${res.status}`);
    }
  } catch (err) {
    console.warn("Google Sheet webhook error:", err?.message || err);
  }
}

/**
 * Atomically locks `email_sent_at` in D1 (unless `forceResend` is true) and
 * dispatches admin email, customer invoice email (without duplicate admin CC),
 * Telegram alert, and Google Sheet sync for a confirmed booking.
 */
export async function dispatchConfirmedBookingNotifications(
  env,
  booking,
  { siteOrigin = "https://lankawayfinder.tours", forceResend = false } = {}
) {
  const adminEmail = resolveAdminEmail(env);
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  const flightNo = booking.flightNumber || booking.flightOrHotel || "Not specified";
  const isMultiDay = booking.tripMode === "multiday";
  const returnInfo =
    !isMultiDay && booking.isRoundTrip && booking.returnDate
      ? `${booking.returnDate} at ${booking.returnTime || "12:00"} (10% Round-Trip Applied)`
      : "";
  const tourEndDate = isMultiDay && booking.returnDate ? booking.returnDate : "";

  let lockAcquired = false;
  const lockTimestamp = new Date().toISOString();

  if (env?.DB && booking?.bookingId && !forceResend) {
    try {
      const lockRes = await env.DB.prepare(
        `UPDATE bookings SET email_sent_at = ? WHERE booking_id = ? AND (email_sent_at IS NULL OR email_sent_at = '')`
      )
        .bind(lockTimestamp, booking.bookingId)
        .run();

      if ((lockRes?.meta?.changes ?? 0) !== 1) {
        return {
          ok: true,
          bookingId: booking.bookingId,
          invoiceId: booking.invoiceId || "",
          flightNumber: flightNo,
          emailChannel: "already-sent",
          note: "Confirmation email already dispatched for this booking."
        };
      }
      lockAcquired = true;
    } catch (lockErr) {
      console.error("D1 email idempotency lock failed:", lockErr);
      return {
        ok: false,
        bookingId: booking.bookingId,
        invoiceId: booking.invoiceId || "",
        flightNumber: flightNo,
        emailChannel: "none",
        emailNote: "Failed to acquire email idempotency lock"
      };
    }
  }

  const tokenSecret = getBookingTokenSecret(env);
  const invoiceSig = await signBookingToken(booking.bookingId, booking.invoiceId, tokenSecret);

  let emailDispatchedVia = "none";
  let deliveredDirectlyToAdmin = false;
  let resendChannel = "none";
  let resendOwnerDeliveredTo = "";
  let emailNote = "";
  let customerEmailSent = false;
  let customerEmailError = "";

  // 1. Primary email channel: Resend
  const trackableFlight = hasTrackableFlightCode(booking.flightNumber);
  const adminSubjectTag = trackableFlight
    ? `✈️ ${booking.flightNumber}`
    : isMultiDay
    ? `${booking.tourDays}-Day Tour`
    : "Private Transfer";
  const customerSubjectTail = trackableFlight ? ` • Flight ${booking.flightNumber}` : "";

  if (env?.RESEND_API_KEY) {
    const adminSend = await sendAdminEmailWithResendFallback({
      apiKey: env.RESEND_API_KEY,
      senderEmail,
      adminEmail,
      replyTo: booking.customerEmail,
      subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [${adminSubjectTag}]: ${booking.originName} -> ${booking.destName} (LKR ${Number(
        booking.chargeLkr
      ).toLocaleString()} / $${booking.chargeUsd} USD)`,
      html: buildAdminDispatchEmailHtml(booking, siteOrigin, invoiceSig)
    });

    if (adminSend.ok) {
      emailDispatchedVia = adminSend.channel;
      resendChannel = adminSend.channel || "resend";
      resendOwnerDeliveredTo = adminSend.deliveredTo || "";
      deliveredDirectlyToAdmin = Boolean(adminSend.deliveredDirectlyToAdmin);
      if (adminSend.note) emailNote = adminSend.note;
    } else if (adminSend.error) {
      emailNote = adminSend.error;
    }

    // Send customer invoice copy via configured sender, falling back to Resend onboarding sender if domain unverified
    if (booking.customerEmail) {
      const custOutcome = await sendCustomerEmailWithOnboardingFallback({
        apiKey: env.RESEND_API_KEY,
        senderEmail,
        adminEmail,
        toEmail: booking.customerEmail,
        subject: `Your Official Invoice & Chauffeur Voucher (${booking.invoiceId}${customerSubjectTail}) — LankaWayfinder.tours`,
        html: buildCustomerInvoiceEmailHtml(booking, siteOrigin, invoiceSig, Boolean(env?.DB)),
        label: "Customer invoice email"
      });
      customerEmailSent = custOutcome.sent;
      customerEmailError = custOutcome.error;
    }
  }

  // 2. Direct admin dispatch guarantee to lankawayfinder@gmail.com via FormSubmit AJAX
  // Runs whenever Resend is unconfigured, failed, or fell back to a sandbox account owner other than lankawayfinder@gmail.com.
  if (!deliveredDirectlyToAdmin) {
    if (String(env?.FORMSUBMIT_ENDPOINT || "").trim().toLowerCase() === "disabled") {
      if (emailDispatchedVia === "none") {
        emailDispatchedVia = "local-sandbox";
        emailNote = "External email dispatch skipped in local sandbox mode.";
      }
    } else {
      const fsResult = await sendFormSubmitAjax({
        adminEmail: ADMIN_EMAIL_DEFAULT,
        formSubmitEndpoint: env?.FORMSUBMIT_ENDPOINT,
        siteOrigin,
        refererPath: "/booking-confirmation/",
        payload: {
          _subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [${adminSubjectTag}] — ${booking.originName} to ${booking.destName}`,
          _replyto: booking.customerEmail,
          _template: "table",
          booking_reference: booking.bookingId,
          invoice_number: booking.invoiceId,
          payment_status: `${booking.paymentPlan === "deposit25" ? "25% Deposit Paid" : "100% Paid in Full"} — LKR ${Number(
            booking.chargeLkr
          ).toLocaleString()} (~$${booking.chargeUsd} USD)`,
          arrival_flight_number: trackableFlight ? booking.flightNumber : flightNo,
          pickup_date_and_time: `${booking.pickupDate} at ${booking.pickupTime}`,
          ...(returnInfo ? { return_pickup: returnInfo } : tourEndDate ? { tour_end_date: tourEndDate } : {}),
          pickup_location: `${booking.originName} (${booking.flightOrHotel || "Standard Pickup"})`,
          dropoff_destination: `${booking.destName} (${booking.dropoffDetail || booking.destName})`,
          ...(isMultiDay
            ? { tour_circuit: booking.waypointLabel || "Custom Multi-Day Circuit" }
            : { stopover_addon: booking.waypointLabel || "Direct Express Transfer" }),
          vehicle_selected: `${booking.vehicleLabel} (${booking.passengersSummary})`,
          customer_paging_name: booking.customerName,
          customer_whatsapp_phone: booking.customerPhone,
          customer_email: booking.customerEmail,
          special_instructions: booking.specialNotes || "None",
          invoice_url: buildCompactSignedInvoiceUrl(booking, siteOrigin, invoiceSig, trackableFlight ? booking.flightNumber : "")
        }
      });

      if (fsResult.ok) {
        emailDispatchedVia =
          emailDispatchedVia === "none" ? fsResult.channel : `${emailDispatchedVia}+${fsResult.channel}`;
        deliveredDirectlyToAdmin = true;
      } else if (fsResult.error) {
        emailNote = emailNote ? `${emailNote} (${fsResult.error})` : fsResult.error;
      }
    }
  }

  // 3. Roll back D1 idempotency lock only if all email channels failed
  if (emailDispatchedVia === "none") {
    if (lockAcquired && env?.DB && booking?.bookingId) {
      try {
        await env.DB.prepare(`UPDATE bookings SET email_sent_at = NULL WHERE booking_id = ? AND email_sent_at = ?`)
          .bind(booking.bookingId, lockTimestamp)
          .run();
      } catch (rollbackErr) {
        console.error("Failed to rollback email_sent_at lock:", rollbackErr);
      }
    }
  } else if (forceResend && env?.DB && booking?.bookingId) {
    try {
      await env.DB.prepare(`UPDATE bookings SET email_sent_at = ? WHERE booking_id = ?`)
        .bind(lockTimestamp, booking.bookingId)
        .run();
    } catch {}
  }

  // 4. Optional Telegram & Google Sheets notifications (never fail caller)
  await sendTelegramNotification(env, booking, flightNo, returnInfo, tourEndDate);
  await syncGoogleSheet(env, booking);

  return {
    ok: true,
    bookingId: booking.bookingId,
    invoiceId: booking.invoiceId,
    flightNumber: flightNo,
    emailChannel: emailDispatchedVia,
    resendChannel,
    resendOwnerDeliveredTo,
    deliveredToAdmin: deliveredDirectlyToAdmin,
    adminRecipient: ADMIN_EMAIL_DEFAULT,
    customerEmailSent,
    ...(customerEmailError ? { customerEmailError } : {}),
    ...(emailNote ? { emailNote } : {})
  };
}

/**
 * Dispatches an admin alert for an ad-hoc Dialog Genie payment without a local booking row.
 */
export async function dispatchGenericGenieAlert(env, payload, genieTxId) {
  const adminEmail = resolveAdminEmail(env);
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  let genericResult = {
    ok: false,
    channel: "none",
    deliveredTo: adminEmail,
    deliveredDirectlyToAdmin: false,
    note: ""
  };

  if (env?.RESEND_API_KEY) {
    genericResult = await sendAdminEmailWithResendFallback({
      apiKey: env.RESEND_API_KEY,
      senderEmail,
      adminEmail,
      subject: `✅ Dialog Genie Payment Received (${payload.amountFormatted || genieTxId})`,
      html: buildGenericPaymentAlertHtml(payload, genieTxId)
    });
  }

  if (
    !genericResult.deliveredDirectlyToAdmin &&
    String(env?.FORMSUBMIT_ENDPOINT || "").trim().toLowerCase() !== "disabled"
  ) {
    const fsResult = await sendFormSubmitAjax({
      adminEmail: ADMIN_EMAIL_DEFAULT,
      formSubmitEndpoint: env?.FORMSUBMIT_ENDPOINT,
      siteOrigin: "https://lankawayfinder.tours",
      refererPath: "/booking-confirmation/",
      payload: {
        _subject: `✅ Dialog Genie Payment Received (${payload.amountFormatted || genieTxId})`,
        _template: "table",
        gateway_transaction_id: genieTxId,
        payment_amount: payload.amountFormatted || String(payload.amount || ""),
        payment_state: payload.state || "CONFIRMED",
        local_booking_id: payload.localId || "Ad-hoc Payment"
      }
    });
    if (fsResult.ok) {
      genericResult = {
        ok: true,
        channel:
          genericResult.channel === "none"
            ? fsResult.channel
            : `${genericResult.channel}+${fsResult.channel}`,
        deliveredTo: ADMIN_EMAIL_DEFAULT,
        deliveredDirectlyToAdmin: true,
        note: genericResult.note || ""
      };
    }
  }

  return genericResult;
}

function buildAdminCancellationEmailHtml(b, reason, siteOrigin, invoiceSig, summary = null) {
  const refundSummary = summary || parseCancellationSummaryFromBooking(b);
  const flightNo = b.flightNumber || b.flightOrHotel || "Not specified";
  const invoiceLink = buildCompactSignedInvoiceUrl(b, siteOrigin, invoiceSig, flightNo);
  const windowLabel =
    b.tripMode === "multiday"
      ? refundSummary.refundPercent >= 100
        ? "Multi-Day Cancelled Online (&ge; 72 Hours Before Day 1 Pickup)"
        : `Multi-Day Cancelled Online (24h–72h Before Day 1 Pickup • ${refundSummary.refundPercent}% Refund)`
      : `Customer Cancelled Online (&ge; 24 Hours Before Pickup • ${refundSummary.refundPercent}% Refund)`;
  const ageAlert = refundSummary.over60Days
    ? `<div style="margin-top:8px;padding:8px 10px;background:#FEF2F2;border:1px solid #DC2626;border-radius:6px;color:#991B1B;font-weight:700;">⚠ Payment is &gt; 60 days old — exceeds Dialog Genie's 60-day automated card-reversal window. Coordinate manual Dialog Finance / bank settlement!</div>`
    : `<div style="margin-top:6px;color:#5C6B73;font-size:12px;">Process LKR reversal in Dialog Genie Merchant Portal (original card only — strictly no cash refunds; completes in 5–7 working days).</div>`;

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;border:2px solid #C2410C;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#7C2D12;color:#FFFFFF;padding:20px 24px;">
      <div style="font-size:12px;font-weight:800;color:#FED7AA;text-transform:uppercase;letter-spacing:0.06em;">
        LankaWayfinder Chauffeur Dispatch Desk • Cancellation &amp; ${refundSummary.refundPercent}% Refund Alert
      </div>
      <h2 style="margin:6px 0 0 0;font-size:22px;color:#FFFFFF;">
        Booking Cancelled: ${escapeHtml(b.bookingId)}
      </h2>
      <p style="margin:4px 0 0 0;font-size:14px;color:#FFEDD5;">
        Invoice: <strong>${escapeHtml(b.invoiceId)}</strong> • Refund Eligible (${refundSummary.refundPercent}%): <strong>LKR ${Number(refundSummary.refundLkr).toLocaleString()} (~$${escapeHtml(refundSummary.refundUsd)} USD)</strong>
      </p>
    </div>
    <div style="padding:24px;font-size:14px;">
      <div style="background:#FFF7ED;border:1px solid #EA580C;border-radius:8px;padding:14px 16px;margin-bottom:18px;">
        <div style="font-size:13px;font-weight:800;color:#C2410C;text-transform:uppercase;">
          ${windowLabel}
        </div>
        <div style="margin-top:6px;color:#364952;">
          <strong>Cancellation Reason:</strong> ${escapeHtml(reason || "Customer self-service cancellation")}
        </div>
        ${ageAlert}
      </div>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:18px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Customer Name:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Customer Email:</td><td style="padding:5px 0;">${escapeHtml(b.customerEmail)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">WhatsApp / Phone:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerPhone)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Ordered:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)} (${escapeHtml(b.passengersSummary)})</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Route:</td><td style="padding:5px 0;">${escapeHtml(b.originName)} &rarr; ${escapeHtml(b.destName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Scheduled Pickup:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Flight Number:</td><td style="padding:5px 0;">${escapeHtml(flightNo)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Original Charge Paid:</td><td style="padding:5px 0;">LKR ${Number(b.chargeLkr).toLocaleString()} (~$${escapeHtml(b.chargeUsd)} USD)</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Gateway Ref:</td><td style="padding:5px 0;">${escapeHtml(b.genieTransactionId || "CONFIRMED")}</td></tr>
      </table>
      <a href="${escapeHtml(invoiceLink)}" style="display:inline-block;background:#16252B;color:#FFFFFF;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;">
        View Cancelled Invoice Record
      </a>
    </div>
  </div>`;
}

function buildCustomerCancellationEmailHtml(b, reason, siteOrigin, invoiceSig, summary = null) {
  const refundSummary = summary || parseCancellationSummaryFromBooking(b);
  const flightNo = b.flightNumber || b.flightOrHotel || "Standard Pickup";
  const invoiceLink = buildCompactSignedInvoiceUrl(b, siteOrigin, invoiceSig, flightNo);
  const policyReasonText =
    refundSummary.refundPercent >= 100
      ? b.tripMode === "multiday"
        ? "cancelled at least 72 hours before Day 1 pickup and qualifies for a <strong>100% full refund</strong>"
        : "cancelled at least 24 hours before your scheduled pickup and qualifies for a <strong>100% full refund</strong>"
      : "cancelled 24–72 hours before Multi-Day Day 1 pickup and qualifies for a <strong>50% partial refund</strong> under our Multi-Day Cancellation Policy";
  const ipgTimelineNote = refundSummary.over60Days
    ? "Because your original payment occurred more than 60 days ago (beyond Dialog Genie IPG's automated 60-day card-reversal window), our Colombo Dispatch Desk is coordinating direct settlement via Dialog Finance PLC / bank transfer to your original account."
    : "Refunds return strictly to your original payment card/account via Dialog Genie Business IPG (no cash refunds) within <strong>5–7 working days</strong>, subject to your issuing bank.";

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;border:1px solid #DCD8D0;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:24px;">
      <span style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;letter-spacing:0.06em;">
        LankaWayfinder.tours • Booking Cancellation &amp; ${refundSummary.refundPercent}% Refund Notice
      </span>
      <h2 style="margin:6px 0 0 0;font-size:22px;color:#FFFFFF;">
        Reservation Cancelled: ${escapeHtml(b.bookingId)}
      </h2>
    </div>
    <div style="padding:24px;">
      <p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:#364952;">
        Dear <strong>${escapeHtml(b.customerName)}</strong>,<br/>
        Your booking (${escapeHtml(b.bookingId)}) for <strong>${escapeHtml(b.vehicleLabel)}</strong> has been ${policyReasonText} of <strong>LKR ${Number(refundSummary.refundLkr).toLocaleString()} (~$${escapeHtml(refundSummary.refundUsd)} USD)</strong> back to your original payment method.
      </p>
      <div style="background:#FFF7ED;border:1px solid #EA580C;border-radius:10px;padding:16px;margin-bottom:18px;font-size:14px;">
        <div><strong>Route:</strong> ${escapeHtml(b.originName)} &rarr; ${escapeHtml(b.destName)}</div>
        <div style="margin-top:4px;"><strong>Scheduled Pickup:</strong> ${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</div>
        <div style="margin-top:4px;"><strong>Refund Eligible:</strong> ${refundSummary.refundPercent}% — LKR ${Number(refundSummary.refundLkr).toLocaleString()} (~$${escapeHtml(refundSummary.refundUsd)} USD)</div>
        ${reason ? `<div style="margin-top:4px;"><strong>Reason:</strong> ${escapeHtml(reason)}</div>` : ""}
        <div style="margin-top:8px;color:#C2410C;font-weight:700;">${ipgTimelineNote}</div>
      </div>
      <a href="${escapeHtml(invoiceLink)}" style="display:inline-block;background:#DC8B19;color:#16252B;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:800;font-size:14px;">
        View Updated Cancellation Record &rarr;
      </a>
      <p style="margin:16px 0 0 0;font-size:12px;color:#5C6B73;line-height:1.5;">
        LankaWayfinder.tours • Country of Domicile: Democratic Socialist Republic of Sri Lanka • Dispatch Support: lankawayfinder@gmail.com • WhatsApp: +94 77 405 2202 • <a href="${escapeHtml(siteOrigin)}/terms-and-conditions/" style="color:#8A4F04;">Terms &amp; Conditions</a>
      </p>
    </div>
  </div>`;
}

async function sendTelegramCancellationNotification(env, booking, reason, summary = null) {
  if (!env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID) return;
  const refundSummary = summary || parseCancellationSummaryFromBooking(booking);
  try {
    const tgText =
      `↺ <b>BOOKING CANCELLED (${refundSummary.refundPercent}% REFUND ELIGIBLE) ${escapeHtml(booking.bookingId)}</b>\n` +
      `🧾 Invoice: <code>${escapeHtml(booking.invoiceId)}</code>\n` +
      `💳 Refund Amount: <b>LKR ${Number(refundSummary.refundLkr).toLocaleString()} (~$${escapeHtml(refundSummary.refundUsd)} USD)</b> (${refundSummary.refundPercent}%)\n` +
      (refundSummary.over60Days ? `⚠️ <b>&gt;60 DAYS SINCE PAYMENT — Manual Dialog Finance Settlement Required</b>\n` : "") +
      `👤 Customer: <b>${escapeHtml(booking.customerName)}</b> (${escapeHtml(booking.customerPhone)})\n` +
      `🚘 Vehicle: <b>${escapeHtml(booking.vehicleLabel)}</b>\n` +
      `📍 Route: <b>${escapeHtml(booking.originName)}</b> → <b>${escapeHtml(booking.destName)}</b>\n` +
      `📅 Pickup: <b>${escapeHtml(booking.pickupDate)} at ${escapeHtml(booking.pickupTime)}</b>` +
      (reason ? `\n📝 Reason: ${escapeHtml(reason)}` : "");

    const tgRes = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text: tgText,
        parse_mode: "HTML"
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!tgRes.ok) {
      const errBody = await tgRes.text().catch(() => "");
      console.warn(`Telegram cancellation notification HTTP ${tgRes.status}:`, errBody);
    }
  } catch (tgErr) {
    console.warn("Telegram cancellation notification error:", tgErr?.message || tgErr);
  }
}

/**
 * Automatically notifies admin dispatch and customer when a booking is cancelled online.
 */
export async function dispatchCancelledBookingNotifications(
  env,
  booking,
  { reason = "", siteOrigin = "https://lankawayfinder.tours", refundSummary = null } = {}
) {
  const adminEmail = resolveAdminEmail(env);
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  const flightNo = booking.flightNumber || booking.flightOrHotel || "Not specified";
  const tokenSecret = getBookingTokenSecret(env);
  const invoiceSig = tokenSecret ? await signBookingToken(booking.bookingId, booking.invoiceId, tokenSecret) : "";
  const effectiveRefund = refundSummary || parseCancellationSummaryFromBooking(booking);

  let emailDispatchedVia = "none";
  let deliveredDirectlyToAdmin = false;
  let emailNote = "";
  let customerEmailSent = false;
  let customerEmailError = "";

  try {
    if (env?.RESEND_API_KEY) {
      const adminSend = await sendAdminEmailWithResendFallback({
        apiKey: env.RESEND_API_KEY,
        senderEmail,
        adminEmail,
        replyTo: booking.customerEmail,
        subject: `↺ BOOKING CANCELLED (${effectiveRefund.refundPercent}% REFUND) ${booking.bookingId} [${booking.vehicleLabel}]: ${booking.originName} -> ${booking.destName}`,
        html: buildAdminCancellationEmailHtml(booking, reason, siteOrigin, invoiceSig, effectiveRefund)
      });

      if (adminSend.ok) {
        emailDispatchedVia = adminSend.channel;
        deliveredDirectlyToAdmin = Boolean(adminSend.deliveredDirectlyToAdmin);
        if (adminSend.note) emailNote = adminSend.note;
      } else if (adminSend.error) {
        emailNote = adminSend.error;
      }

      if (booking.customerEmail) {
        const custOutcome = await sendCustomerEmailWithOnboardingFallback({
          apiKey: env.RESEND_API_KEY,
          senderEmail,
          adminEmail,
          toEmail: booking.customerEmail,
          subject: `Booking Cancelled & ${effectiveRefund.refundPercent}% Refund Initiated (${booking.bookingId}) — LankaWayfinder.tours`,
          html: buildCustomerCancellationEmailHtml(booking, reason, siteOrigin, invoiceSig, effectiveRefund),
          label: "Customer cancellation email"
        });
        customerEmailSent = custOutcome.sent;
        customerEmailError = custOutcome.error;
      }
    }

    if (!deliveredDirectlyToAdmin) {
      if (String(env?.FORMSUBMIT_ENDPOINT || "").trim().toLowerCase() === "disabled") {
        if (emailDispatchedVia === "none") {
          emailDispatchedVia = "local-sandbox";
          emailNote = "External cancellation email dispatch skipped in local sandbox mode.";
        }
      } else {
        const fsResult = await sendFormSubmitAjax({
          adminEmail: ADMIN_EMAIL_DEFAULT,
          formSubmitEndpoint: env?.FORMSUBMIT_ENDPOINT,
          siteOrigin,
          refererPath: "/booking-confirmation/",
          payload: {
            _subject: `↺ BOOKING CANCELLED (${effectiveRefund.refundPercent}% REFUND) ${booking.bookingId} — ${booking.vehicleLabel}`,
            _replyto: booking.customerEmail,
            _template: "table",
            booking_reference: booking.bookingId,
            invoice_number: booking.invoiceId,
            cancellation_status: `CANCELLED BY CUSTOMER — ${effectiveRefund.refundPercent}% Refund Eligible (LKR ${Number(
              effectiveRefund.refundLkr
            ).toLocaleString()} / ~$${effectiveRefund.refundUsd} USD${
              effectiveRefund.over60Days ? " • Paid >60 days ago (manual settlement)" : ""
            })`,
            cancellation_reason: reason || "Customer self-service cancellation",
            vehicle_selected: `${booking.vehicleLabel} (${booking.passengersSummary})`,
            pickup_date_and_time: `${booking.pickupDate} at ${booking.pickupTime}`,
            pickup_location: booking.originName,
            dropoff_destination: booking.destName,
            arrival_flight_number: flightNo,
            customer_paging_name: booking.customerName,
            customer_whatsapp_phone: booking.customerPhone,
            customer_email: booking.customerEmail
          }
        });
        if (fsResult.ok) {
          emailDispatchedVia =
            emailDispatchedVia === "none" ? fsResult.channel : `${emailDispatchedVia}+${fsResult.channel}`;
          deliveredDirectlyToAdmin = true;
        } else if (fsResult.error) {
          emailNote = emailNote ? `${emailNote} (${fsResult.error})` : fsResult.error;
        }
      }
    }

    await sendTelegramCancellationNotification(env, booking, reason, effectiveRefund);
    await syncGoogleSheet(env, booking);
  } catch (err) {
    console.warn("Cancellation dispatch error:", err?.message || err);
  }

  const emailDelivered = deliveredDirectlyToAdmin || customerEmailSent || emailDispatchedVia !== "none";

  return {
    ok: emailDelivered,
    bookingId: booking.bookingId,
    invoiceId: booking.invoiceId || "",
    emailChannel: emailDispatchedVia,
    deliveredToAdmin: deliveredDirectlyToAdmin,
    adminRecipient: ADMIN_EMAIL_DEFAULT,
    customerEmailSent,
    ...(customerEmailError ? { customerEmailError } : {}),
    ...(emailNote ? { emailNote } : {})
  };
}
