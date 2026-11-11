/**
 * Shared booking confirmation, email/Telegram/Sheets dispatch, and
 * Dialog Genie transaction verification helpers for Cloudflare Pages Functions.
 */

import { getBookingTokenSecret, signBookingToken } from "./booking-token.js";

export const ADMIN_EMAIL_DEFAULT = "lankawayfinder@gmail.com";
export const SENDER_EMAIL_DEFAULT = "LankaWayfinder Bookings <bookings@lankawayfinder.tours>";

const PAID_GENIE_STATES = new Set(["CONFIRMED", "COMPLETED", "PAID", "CAPTURED", "SETTLED"]);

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
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

/**
 * Sends an admin email via Resend using the configured verified sender,
 * falling back to `onboarding@resend.dev` and the sandbox account owner if unverified.
 */
export async function sendAdminEmailWithResendFallback({ apiKey, senderEmail, adminEmail, replyTo, subject, html }) {
  try {
    const primary = await postResendEmail(apiKey, {
      from: senderEmail,
      to: [adminEmail],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html
    });
    if (primary.ok) {
      return {
        ok: true,
        channel: "resend",
        deliveredTo: adminEmail,
        domainVerified: true,
        id: primary.data?.id || ""
      };
    }

    const onboardingSender = "LankaWayfinder Dispatch <onboarding@resend.dev>";
    const second = await postResendEmail(apiKey, {
      from: onboardingSender,
      to: [adminEmail],
      ...(replyTo ? { reply_to: replyTo } : {}),
      subject,
      html
    });
    if (second.ok) {
      return {
        ok: true,
        channel: "resend-onboarding",
        deliveredTo: adminEmail,
        domainVerified: false,
        id: second.data?.id || ""
      };
    }

    const msg = String(second.data?.message || "");
    const ownerMatch = msg.match(/\(([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\)/);
    if (ownerMatch && ownerMatch[1] && ownerMatch[1].toLowerCase() !== adminEmail.toLowerCase()) {
      const ownerEmail = ownerMatch[1];
      const third = await postResendEmail(apiKey, {
        from: onboardingSender,
        to: [ownerEmail],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        html
      });
      if (third.ok) {
        return {
          ok: true,
          channel: "resend-owner-fallback",
          deliveredTo: ownerEmail,
          domainVerified: false,
          id: third.data?.id || "",
          note: `Verify lankawayfinder.tours in Resend Domains to also deliver to ${adminEmail} and customers; delivered to Resend owner (${ownerEmail}).`
        };
      }
    }

    return {
      ok: false,
      channel: "none",
      error: second.data?.message || primary.data?.message || `Resend HTTP ${second.status}`
    };
  } catch (err) {
    return {
      ok: false,
      channel: "none",
      error: err?.message || "Resend request failed"
    };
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
    const fsTarget = formSubmitEndpoint || encodeURIComponent(adminEmail);
    const fsRes = await fetch(`https://formsubmit.co/ajax/${fsTarget}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Origin: siteOrigin,
        Referer: `${siteOrigin}${refererPath}`
      },
      body: JSON.stringify(payload)
    });
    const fsData = await fsRes.json().catch(() => null);
    if (fsRes.ok && (fsData?.success === "true" || fsData?.success === true)) {
      return { ok: true, channel: "formsubmit-auto" };
    }
    return {
      ok: false,
      channel: "none",
      error: fsData?.message || `FormSubmit HTTP ${fsRes.status}`
    };
  } catch (err) {
    return {
      ok: false,
      channel: "none",
      error: err?.message || "FormSubmit fallback failed"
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

function buildCustomerInvoiceUrl(b, siteOrigin, invoiceSig, hasD1) {
  const params = new URLSearchParams({
    id: b.bookingId,
    inv: b.invoiceId || `INV-${b.bookingId}`,
    status: "PAID"
  });
  if (invoiceSig) params.set("sig", invoiceSig);

  if (!hasD1) {
    const flightNo = b.flightNumber || b.flightOrHotel || "Standard Pickup";
    params.set("name", b.customerName);
    params.set("email", b.customerEmail);
    params.set("phone", b.customerPhone);
    params.set("mode", b.tripMode || "transfer");
    params.set("days", String(b.tourDays || 7));
    params.set("origin", b.originName);
    params.set("dest", b.destName);
    params.set("waypoint", b.waypointLabel || "Direct Express Transfer");
    params.set("vehicle", b.vehicleLabel);
    params.set("date", b.pickupDate);
    params.set("time", b.pickupTime);
    params.set("roundTrip", b.isRoundTrip ? "1" : "0");
    params.set("returnDate", b.returnDate || "");
    params.set("returnTime", b.returnTime || "");
    params.set("flightNo", flightNo);
    params.set("flight", b.flightOrHotel || b.originName || "CMB Airport Arrivals");
    params.set("dropoff", b.dropoffDetail || b.destName || "Standard Drop-off");
    params.set("pax", b.passengersSummary || "2 Passengers");
    params.set("notes", b.specialNotes || "");
    params.set("km", String(b.distanceKm || 148));
    params.set("duration", b.durationText || "3 hrs 15 mins");
    params.set("plan", b.paymentPlan || "full");
    params.set("totalUsd", String(b.totalUsd));
    params.set("totalLkr", String(b.totalLkr));
    params.set("paidUsd", String(b.chargeUsd));
    params.set("paidLkr", String(b.chargeLkr));
  }

  return `${siteOrigin}/booking-confirmation/?${params.toString()}`;
}

function buildAdminDispatchEmailHtml(b, siteOrigin, invoiceSig) {
  const cleanPhoneDigits = String(b.customerPhone || "").replace(/[^\d]/g, "");
  const flightNo = b.flightNumber || b.flightOrHotel || "Not specified";
  const pickupTerminalOrHotel = b.flightOrHotel || b.originName || "CMB Airport Arrivals";
  const dropoffHotelOrAddress = b.dropoffDetail || b.destName || "Standard Drop-off";
  const returnInfo =
    b.isRoundTrip && b.returnDate
      ? `${b.returnDate} at ${b.returnTime || "12:00"} (10% Round-Trip Applied)`
      : "";

  const waCustomerLink = `https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(
    `Hi ${b.customerName}! Thank you for your confirmed booking (${b.bookingId}) with LankaWayfinder.\n\n` +
      `✈️ Flight Number: ${flightNo}\n` +
      `📍 Pickup: ${b.originName} (${pickupTerminalOrHotel})\n` +
      `🏁 Drop-off: ${b.destName} (${dropoffHotelOrAddress})\n` +
      `📅 Date & Time: ${b.pickupDate} at ${b.pickupTime}\n` +
      (returnInfo ? `🔁 Return Pickup: ${returnInfo}\n` : "") +
      `🚘 Vehicle: ${b.vehicleLabel} (${b.passengersSummary})\n\n` +
      `Our licensed chauffeur will track your flight (${flightNo}) and meet you with a LankaWayfinder paging board bearing your name.`
  )}`;

  const gmapsRouteUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    b.originName + ", Sri Lanka"
  )}&destination=${encodeURIComponent(b.destName + ", Sri Lanka")}&travelmode=driving`;

  const flightTrackUrl = `https://www.google.com/search?q=${encodeURIComponent("flight " + flightNo + " live status")}`;
  const invoiceLink = buildCompactSignedInvoiceUrl(b, siteOrigin, invoiceSig, flightNo);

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
        Invoice: <strong>${escapeHtml(b.invoiceId)}</strong> • Flight: <strong style="color:#F3B755;">${escapeHtml(flightNo)}</strong> • Gateway Ref: <strong>${escapeHtml(b.genieTransactionId || "VERIFIED")}</strong>
      </p>
    </div>

    <div style="padding:24px;">
      <div style="background:#FEF3C7;border:1.5px solid #F59E0B;border-radius:8px;padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <div>
          <div style="font-size:11px;font-weight:800;color:#92400E;text-transform:uppercase;letter-spacing:0.05em;">
            ✈️ Airport Meet &amp; Greet Flight Tracking
          </div>
          <div style="font-size:18px;font-weight:800;color:#16252B;margin-top:2px;">
            Flight Number: ${escapeHtml(flightNo)}
          </div>
        </div>
        <a href="${flightTrackUrl}" style="background:#16252B;color:#F3B755;text-decoration:none;padding:7px 12px;border-radius:6px;font-size:12px;font-weight:700;">
          Track Flight Live &rarr;
        </a>
      </div>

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
        1. Customer Contact &amp; Airport Paging Sign
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Paging Sign Name:</td><td style="padding:5px 0;font-weight:800;font-size:15px;">${escapeHtml(b.customerName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Customer Email:</td><td style="padding:5px 0;"><a href="mailto:${escapeHtml(b.customerEmail)}" style="color:#0B57D0;font-weight:600;">${escapeHtml(b.customerEmail)}</a></td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">WhatsApp / Phone:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerPhone)} &nbsp; <a href="${waCustomerLink}" style="background:#10B981;color:#FFFFFF;text-decoration:none;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;">Open Chat in WhatsApp &rarr;</a></td></tr>
      </table>

      <h3 style="font-size:15px;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #E2DFD9;padding-bottom:6px;margin:0 0 12px 0;">
        2. Flight, Pickup, Drop-off &amp; Vehicle Details
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Service Mode:</td><td style="padding:5px 0;font-weight:700;">${b.tripMode === "multiday" ? `${escapeHtml(b.tourDays)}-Day Private Chauffeur Tour (Vehicle + Driver Only)` : "Point-to-Point Private Airport Transfer"}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">✈️ Flight Number:</td><td style="padding:5px 0;font-weight:800;color:#92400E;font-size:15px;">${escapeHtml(flightNo)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Terminal / Hotel:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(pickupTerminalOrHotel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Hotel / Villa:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(dropoffHotelOrAddress)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Stopover / Addon:</td><td style="padding:5px 0;">${escapeHtml(b.waypointLabel || "Direct Express Transfer")}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
        ${returnInfo ? `<tr><td style="padding:5px 0;color:#5C6B73;">Return Pickup:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(returnInfo)}</td></tr>` : ""}
        <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Category:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Passengers &amp; Bags:</td><td style="padding:5px 0;">${escapeHtml(b.passengersSummary)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Est. Distance:</td><td style="padding:5px 0;">${escapeHtml(b.distanceKm)} km (${escapeHtml(b.durationText)})</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Special Instructions:</td><td style="padding:5px 0;">${escapeHtml(b.specialNotes || "None")}</td></tr>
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
  const flightNo = b.flightNumber || b.flightOrHotel || "Standard Pickup";
  const pickupTerminalOrHotel = b.flightOrHotel || b.originName || "CMB Airport Arrivals";
  const dropoffHotelOrAddress = b.dropoffDetail || b.destName || "Standard Drop-off";
  const returnInfo =
    b.isRoundTrip && b.returnDate ? `${b.returnDate} at ${b.returnTime || "12:00"} (10% Round-Trip Applied)` : "";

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
        Thank you for booking your private vehicle and licensed chauffeur with <strong>LankaWayfinder</strong>. Below is your official invoice and airport dispatch voucher.
      </p>

      <div style="background:#FAF8F5;border:1px solid #E2DFD9;border-radius:10px;padding:16px;margin-bottom:20px;">
        <table style="width:100%;font-size:14px;border-collapse:collapse;">
          <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Booking Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.bookingId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Invoice Number:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.invoiceId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Dialog Genie Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.genieTransactionId || "CONFIRMED")}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">✈️ Flight Number:</td><td style="padding:5px 0;font-weight:800;color:#92400E;">${escapeHtml(flightNo)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)} (${escapeHtml(pickupTerminalOrHotel)})</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Destination:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)} (${escapeHtml(dropoffHotelOrAddress)})</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
          ${returnInfo ? `<tr><td style="padding:5px 0;color:#5C6B73;">Return Pickup:</td><td style="padding:5px 0;font-weight:700;color:#0E6A3B;">${escapeHtml(returnInfo)}</td></tr>` : ""}
          <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Category:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)} (Strictly Vehicle + Driver Only)</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">All-In Inclusions:</td><td style="padding:5px 0;color:#0E6A3B;font-weight:600;">Fuel, Expressway Tolls, Commercial Insurance &amp; Driver Meals/Lodging Included</td></tr>
        </table>
      </div>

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
          `Hi LankaWayfinder Dispatch, here is my confirmed booking voucher ${b.bookingId} (Flight: ${flightNo} • ${b.originName} to ${b.destName} on ${b.pickupDate} at ${b.pickupTime}).`
        )}" style="background:#16252B;color:#FFFFFF;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700;font-size:14px;">
          WhatsApp Chauffeur Desk (+94 77 405 2202)
        </a>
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

async function sendTelegramNotification(env, booking, flightNo, returnInfo) {
  if (!env?.TELEGRAM_BOT_TOKEN || !env?.TELEGRAM_CHAT_ID) return;

  try {
    const cleanPhone = String(booking.customerPhone || "").replace(/[^\d]/g, "");
    const tgText =
      `✅ <b>CONFIRMED BOOKING ${escapeHtml(booking.bookingId)}</b>\n` +
      `🧾 Invoice: <code>${escapeHtml(booking.invoiceId)}</code>\n` +
      `✈️ <b>Flight Number: ${escapeHtml(flightNo)}</b>\n` +
      `💳 Paid: <b>LKR ${Number(booking.chargeLkr).toLocaleString()} (~$${escapeHtml(booking.chargeUsd)} USD)</b>\n` +
      `👤 Customer: <b>${escapeHtml(booking.customerName)}</b>\n` +
      `📱 WhatsApp: ${escapeHtml(booking.customerPhone)}` +
      (cleanPhone ? ` (<a href="https://wa.me/${cleanPhone}">Open Chat</a>)` : "") +
      `\n📧 Email: ${escapeHtml(booking.customerEmail)}\n` +
      `📍 Pickup: <b>${escapeHtml(booking.originName)}</b> (${escapeHtml(booking.flightOrHotel || "Terminal")})\n` +
      `🏁 Drop-off: <b>${escapeHtml(booking.destName)}</b> (${escapeHtml(booking.dropoffDetail || booking.destName)})\n` +
      `📅 Date &amp; Time: <b>${escapeHtml(booking.pickupDate)} at ${escapeHtml(booking.pickupTime)}</b>\n` +
      (returnInfo ? `🔁 Return: <b>${escapeHtml(returnInfo)}</b>\n` : "") +
      `🚘 Vehicle: <b>${escapeHtml(booking.vehicleLabel)}</b> (${escapeHtml(booking.passengersSummary)})`;

    const tgRes = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text: tgText,
        parse_mode: "HTML"
      })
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
      body: JSON.stringify(booking)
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
  const adminEmail = (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT;
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  const flightNo = booking.flightNumber || booking.flightOrHotel || "Not specified";
  const returnInfo =
    booking.isRoundTrip && booking.returnDate
      ? `${booking.returnDate} at ${booking.returnTime || "12:00"} (10% Round-Trip Applied)`
      : "";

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
          dispatchedTo: adminEmail,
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
        dispatchedTo: adminEmail,
        emailChannel: "none",
        emailNote: lockErr?.message || "Failed to acquire email idempotency lock"
      };
    }
  }

  const tokenSecret = getBookingTokenSecret(env);
  const invoiceSig = await signBookingToken(booking.bookingId, booking.invoiceId, tokenSecret);

  let emailDispatchedVia = "none";
  let dispatchedToAddress = adminEmail;
  let emailNote = "";
  let customerEmailSent = false;
  let customerEmailError = "";

  // 1. Primary email channel: Resend
  if (env?.RESEND_API_KEY) {
    const adminSend = await sendAdminEmailWithResendFallback({
      apiKey: env.RESEND_API_KEY,
      senderEmail,
      adminEmail,
      replyTo: booking.customerEmail,
      subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [✈️ ${flightNo}]: ${booking.originName} -> ${booking.destName} (LKR ${Number(
        booking.chargeLkr
      ).toLocaleString()} / $${booking.chargeUsd} USD)`,
      html: buildAdminDispatchEmailHtml(booking, siteOrigin, invoiceSig)
    });

    if (adminSend.ok) {
      emailDispatchedVia = adminSend.channel;
      dispatchedToAddress = adminSend.deliveredTo;
      if (adminSend.note) emailNote = adminSend.note;
    } else if (adminSend.error) {
      emailNote = adminSend.error;
    }

    // Send customer invoice copy when custom domain is verified (do not CC admin to avoid duplicate admin emails)
    if (adminSend.domainVerified && booking.customerEmail) {
      try {
        const custRes = await postResendEmail(env.RESEND_API_KEY, {
          from: senderEmail,
          to: [booking.customerEmail],
          reply_to: adminEmail,
          subject: `Your Official Invoice & Chauffeur Voucher (${booking.invoiceId} • Flight ${flightNo}) — LankaWayfinder.tours`,
          html: buildCustomerInvoiceEmailHtml(booking, siteOrigin, invoiceSig, Boolean(env?.DB))
        });
        customerEmailSent = Boolean(custRes.ok);
        if (!custRes.ok) {
          customerEmailError = custRes.data?.message || `Resend customer email HTTP ${custRes.status}`;
          console.error("Customer invoice email failed:", customerEmailError);
        }
      } catch (custErr) {
        customerEmailError = custErr?.message || "Customer invoice email request failed";
        console.error("Customer invoice email exception:", customerEmailError);
      }
    }
  }

  // 2. Secondary fallback: FormSubmit AJAX
  if (emailDispatchedVia === "none") {
    const fsResult = await sendFormSubmitAjax({
      adminEmail,
      formSubmitEndpoint: env?.FORMSUBMIT_ENDPOINT,
      siteOrigin,
      refererPath: "/booking-confirmation/",
      payload: {
        _subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [Flight: ${flightNo}] — ${booking.originName} to ${booking.destName}`,
        _replyto: booking.customerEmail,
        _template: "table",
        booking_reference: booking.bookingId,
        invoice_number: booking.invoiceId,
        payment_status: `${booking.paymentPlan === "deposit25" ? "25% Deposit Paid" : "100% Paid in Full"} — LKR ${Number(
          booking.chargeLkr
        ).toLocaleString()} (~$${booking.chargeUsd} USD)`,
        arrival_flight_number: flightNo,
        pickup_date_and_time: `${booking.pickupDate} at ${booking.pickupTime}`,
        ...(returnInfo ? { return_pickup: returnInfo } : {}),
        pickup_location: `${booking.originName} (${booking.flightOrHotel || "Standard Pickup"})`,
        dropoff_destination: `${booking.destName} (${booking.dropoffDetail || booking.destName})`,
        stopover_addon: booking.waypointLabel || "Direct Express Transfer",
        vehicle_selected: `${booking.vehicleLabel} (${booking.passengersSummary})`,
        customer_paging_name: booking.customerName,
        customer_whatsapp_phone: booking.customerPhone,
        customer_email: booking.customerEmail,
        special_instructions: booking.specialNotes || "None",
        invoice_url: buildCompactSignedInvoiceUrl(booking, siteOrigin, invoiceSig, flightNo)
      }
    });

    if (fsResult.ok) {
      emailDispatchedVia = fsResult.channel;
    } else if (fsResult.error) {
      emailNote = fsResult.error;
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
  await sendTelegramNotification(env, booking, flightNo, returnInfo);
  await syncGoogleSheet(env, booking);

  return {
    ok: true,
    bookingId: booking.bookingId,
    invoiceId: booking.invoiceId,
    flightNumber: flightNo,
    dispatchedTo: dispatchedToAddress,
    emailChannel: emailDispatchedVia,
    customerEmailSent,
    ...(customerEmailError ? { customerEmailError } : {}),
    ...(emailNote ? { emailNote } : {})
  };
}

/**
 * Dispatches an admin alert for an ad-hoc Dialog Genie payment without a local booking row.
 */
export async function dispatchGenericGenieAlert(env, payload, genieTxId) {
  const adminEmail = (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT;
  const senderEmail = (env && env.SENDER_EMAIL) || SENDER_EMAIL_DEFAULT;
  let genericResult = { ok: false, channel: "none", deliveredTo: adminEmail, note: "" };

  if (env?.RESEND_API_KEY) {
    genericResult = await sendAdminEmailWithResendFallback({
      apiKey: env.RESEND_API_KEY,
      senderEmail,
      adminEmail,
      subject: `✅ Dialog Genie Payment Received (${payload.amountFormatted || genieTxId})`,
      html: buildGenericPaymentAlertHtml(payload, genieTxId)
    });
  }

  return genericResult;
}
