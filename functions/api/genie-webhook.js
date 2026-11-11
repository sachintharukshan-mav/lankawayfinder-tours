/**
 * Cloudflare Pages Function: /api/genie-webhook
 * Official Global & Single-Transaction Webhook Listener for Dialog Genie Business Connect (v2):
 *  - Supports GET/HEAD/OPTIONS verification checks from Dialog Genie Merchant Portal
 *  - Verifies SHA-256 webhook signature (X-Signature-Nonce, X-Signature-Timestamp, X-Signature)
 *    & optionally cross-checks transaction state via GET /public/v2/transactions/{transactionId}
 *  - Enforces confirmed-state filtering (skips INITIATED, QR_CODE_GENERATED, CANCELLED, FAILED, VOIDED)
 *  - Enforces D1 idempotency (`email_sent_at`) so global + per-transaction webhooks never double-email
 *  - Dispatches full Flight Number + pickup sheet to lankawayfinder@gmail.com and HTML invoice to customer
 */

const ADMIN_EMAIL_DEFAULT = "lankawayfinder@gmail.com";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isConfirmedPaymentState(rawState) {
  const s = String(rawState || "").toUpperCase().trim();
  return s === "CONFIRMED" || s === "COMPLETED" || s === "PAID" || s === "CAPTURED" || s === "SETTLED";
}

async function postResendEmail(apiKey, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function sendAdminEmailWithResendFallback({ apiKey, senderEmail, adminEmail, replyTo, subject, html }) {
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

  // Extract Resend sandbox owner email if domain isn't verified yet (e.g. "(sachintha.bit@gmail.com)")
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
}

async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyGenieWebhookSignature(request, apiKey) {
  const signature = request.headers.get("X-Signature") || request.headers.get("x-signature");
  if (!signature || !apiKey) return { checked: false, valid: true };

  const nonce = request.headers.get("X-Signature-Nonce") || request.headers.get("x-signature-nonce") || "";
  const timestamp =
    request.headers.get("X-Signature-Timestamp") || request.headers.get("x-signature-timestamp") || "";
  const expected = await sha256Hex(`${nonce}${timestamp}${apiKey.trim()}`);
  return {
    checked: true,
    valid: signature.toLowerCase().trim() === expected.toLowerCase()
  };
}

function buildAdminDispatchEmailHtml(b, siteOrigin) {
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
        <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Service Mode:</td><td style="padding:5px 0;font-weight:700;">${b.tripMode === "multiday" ? `${b.tourDays}-Day Private Chauffeur Tour (Vehicle + Driver Only)` : "Point-to-Point Private Airport Transfer"}</td></tr>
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
        <a href="${siteOrigin}/booking-confirmation/?id=${encodeURIComponent(b.bookingId)}&flightNo=${encodeURIComponent(flightNo)}" style="background:#F3EFEA;color:#16252B;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;border:1px solid #C8C4BC;">
          View Customer Invoice
        </a>
      </div>
    </div>
  </div>`;
}

function buildCustomerInvoiceEmailHtml(b, siteOrigin) {
  const balanceUsd = Math.max(0, Number(b.totalUsd) - Number(b.chargeUsd));
  const balanceLkr = Math.max(0, Number(b.totalLkr) - Number(b.chargeLkr));
  const flightNo = b.flightNumber || b.flightOrHotel || "Standard Pickup";
  const pickupTerminalOrHotel = b.flightOrHotel || b.originName || "CMB Airport Arrivals";
  const dropoffHotelOrAddress = b.dropoffDetail || b.destName || "Standard Drop-off";
  const returnInfo =
    b.isRoundTrip && b.returnDate ? `${b.returnDate} at ${b.returnTime || "12:00"} (10% Round-Trip Applied)` : "";

  const invParams = new URLSearchParams({
    id: b.bookingId,
    inv: b.invoiceId,
    name: b.customerName,
    email: b.customerEmail,
    phone: b.customerPhone,
    mode: b.tripMode || "transfer",
    days: String(b.tourDays || 7),
    origin: b.originName,
    dest: b.destName,
    waypoint: b.waypointLabel || "Direct Express Transfer",
    vehicle: b.vehicleLabel,
    date: b.pickupDate,
    time: b.pickupTime,
    roundTrip: b.isRoundTrip ? "1" : "0",
    returnDate: b.returnDate || "",
    returnTime: b.returnTime || "",
    flightNo,
    flight: pickupTerminalOrHotel,
    dropoff: dropoffHotelOrAddress,
    pax: b.passengersSummary || "2 Passengers",
    notes: b.specialNotes || "",
    km: String(b.distanceKm || 148),
    duration: b.durationText || "3 hrs 15 mins",
    plan: b.paymentPlan || "full",
    totalUsd: String(b.totalUsd),
    totalLkr: String(b.totalLkr),
    paidUsd: String(b.chargeUsd),
    paidLkr: String(b.chargeLkr),
    status: "PAID"
  });
  const invoiceLink = `${siteOrigin}/booking-confirmation/?${invParams.toString()}`;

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
        <a href="${invoiceLink}" style="background:#DC8B19;color:#16252B;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:800;font-size:14px;">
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
    // 1. Verify Dialog Genie SHA-256 signature if X-Signature headers are sent
    if (env && env.GENIE_API_KEY) {
      const sigCheck = await verifyGenieWebhookSignature(request, env.GENIE_API_KEY);
      if (sigCheck.checked && !sigCheck.valid) {
        return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    const payload = await request.json().catch(() => ({}));
    let bookingId = String(payload.localId || payload.bookingId || payload.customerReference || "").trim();
    const genieTxId = String(payload.transactionId || payload.id || "GENIE-VERIFIED").trim();
    let state = String(payload.state || payload.status || "").toUpperCase().trim();

    // 2. Cross-verify transaction status against Dialog Genie API when external Genie transactionId arrives
    if (env && env.GENIE_API_KEY && genieTxId && !genieTxId.startsWith("GENIE-READY-") && genieTxId.length >= 16) {
      try {
        const genieBaseHost =
          env.GENIE_ENV === "sandbox" ? "https://api.uat.geniebiz.lk" : "https://api.geniebiz.lk";
        const txCheckRes = await fetch(`${genieBaseHost}/public/v2/transactions/${encodeURIComponent(genieTxId)}`, {
          headers: {
            Accept: "application/json",
            Authorization: env.GENIE_API_KEY.trim()
          }
        });
        if (txCheckRes.ok) {
          const txData = await txCheckRes.json().catch(() => null);
          if (txData?.state) state = String(txData.state).toUpperCase().trim();
          if (!bookingId && txData?.localId) bookingId = String(txData.localId).trim();
        }
      } catch (verifyErr) {
        console.warn("Genie API source-of-truth lookup skipped:", verifyErr);
      }
    }

    if (!state) state = "CONFIRMED";
    const isPaid = isConfirmedPaymentState(state);

    let booking = payload.bookingSnapshot || null;
    let alreadyDispatched = false;

    // 3. Update & Retrieve Booking from Cloudflare D1 (`env.DB`) if bound
    if (env && env.DB && bookingId) {
      try {
        try {
          await env.DB.prepare("ALTER TABLE bookings ADD COLUMN email_sent_at TEXT").run();
        } catch {}

        const existing = await env.DB.prepare("SELECT status, email_sent_at FROM bookings WHERE booking_id = ?")
          .bind(bookingId)
          .first();

        alreadyDispatched = Boolean(existing?.email_sent_at);

        const newStatus = isPaid ? "CONFIRMED" : state || "PENDING_PAYMENT";
        await env.DB.prepare(
          `UPDATE bookings SET status = ?, genie_transaction_id = ?, updated_at = ? WHERE booking_id = ?`
        )
          .bind(newStatus, genieTxId, new Date().toISOString(), bookingId)
          .run();

        const row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
        if (row) {
          booking = {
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
            genieTransactionId: row.genie_transaction_id
          };
        }
      } catch (dbErr) {
        console.error("D1 webhook update error:", dbErr);
      }
    }

    // 4. Do NOT dispatch confirmed invoices/emails for INITIATED, QR_CODE_GENERATED, CANCELLED, FAILED, or VOIDED states
    if (!isPaid) {
      return new Response(
        JSON.stringify({
          ok: true,
          bookingId: bookingId || null,
          status: state,
          emailChannel: "skipped-unpaid",
          note: "Transaction state is not CONFIRMED/PAID; no confirmed dispatch email sent."
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (alreadyDispatched && !payload.forceResend) {
      return new Response(
        JSON.stringify({
          ok: true,
          bookingId,
          invoiceId: booking?.invoiceId || "",
          emailChannel: "already-sent",
          note: "Confirmation email already dispatched for this booking."
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // 5. Handle ad-hoc Global Webhook payments (e.g. direct Payment Links created inside Dialog Genie Dashboard)
    if (!booking) {
      let genericResult = { ok: false, channel: "none", deliveredTo: adminEmail, note: "" };
      if (env && env.RESEND_API_KEY) {
        const senderEmail = env.SENDER_EMAIL || "LankaWayfinder Bookings <bookings@lankawayfinder.tours>";
        genericResult = await sendAdminEmailWithResendFallback({
          apiKey: env.RESEND_API_KEY,
          senderEmail,
          adminEmail,
          subject: `✅ Dialog Genie Payment Received (${payload.amountFormatted || genieTxId})`,
          html: buildGenericPaymentAlertHtml(payload, genieTxId)
        });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          transactionId: genieTxId,
          bookingId: bookingId || null,
          dispatchedTo: genericResult.deliveredTo || adminEmail,
          emailChannel: genericResult.channel || "none",
          note:
            genericResult.note ||
            genericResult.error ||
            "Global webhook CONFIRMED transaction processed (no local booking record matched)."
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    booking.genieTransactionId = genieTxId;
    const flightNo = booking.flightNumber || booking.flightOrHotel || "Not specified";
    const returnInfo =
      booking.isRoundTrip && booking.returnDate
        ? `${booking.returnDate} at ${booking.returnTime || "12:00"} (10% Round-Trip Applied)`
        : "";
    let emailDispatchedVia = "none";
    let dispatchedToAddress = adminEmail;
    let emailNote = "";

    // 6. Primary Automated Email Channel: Resend API (3,000 emails/mo free) when RESEND_API_KEY is set
    if (env && env.RESEND_API_KEY) {
      const senderEmail = env.SENDER_EMAIL || "LankaWayfinder Bookings <bookings@lankawayfinder.tours>";

      const adminSend = await sendAdminEmailWithResendFallback({
        apiKey: env.RESEND_API_KEY,
        senderEmail,
        adminEmail,
        replyTo: booking.customerEmail,
        subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [✈️ ${flightNo}]: ${booking.originName} -> ${booking.destName} (LKR ${Number(
          booking.chargeLkr
        ).toLocaleString()} / $${booking.chargeUsd} USD)`,
        html: buildAdminDispatchEmailHtml(booking, siteOrigin)
      });

      if (adminSend.ok) {
        emailDispatchedVia = adminSend.channel;
        dispatchedToAddress = adminSend.deliveredTo;
        if (adminSend.note) emailNote = adminSend.note;
      } else if (adminSend.error) {
        emailNote = adminSend.error;
      }

      // Send customer invoice copy when custom domain is verified on Resend
      if (adminSend.domainVerified && booking.customerEmail) {
        await postResendEmail(env.RESEND_API_KEY, {
          from: senderEmail,
          to: [booking.customerEmail],
          cc: [adminEmail],
          reply_to: adminEmail,
          subject: `Your Official Invoice & Chauffeur Voucher (${booking.invoiceId} • Flight ${flightNo}) — LankaWayfinder.tours`,
          html: buildCustomerInvoiceEmailHtml(booking, siteOrigin)
        });
      }
    }

    // 7. Secondary Automatic Dispatch Fallback (FormSubmit AJAX -> lankawayfinder@gmail.com)
    if (emailDispatchedVia === "none") {
      try {
        const fsTarget = (env && env.FORMSUBMIT_ENDPOINT) || encodeURIComponent(adminEmail);
        const fsRes = await fetch(`https://formsubmit.co/ajax/${fsTarget}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Origin: siteOrigin,
            Referer: `${siteOrigin}/booking-confirmation/`
          },
          body: JSON.stringify({
            _subject: `✅ CONFIRMED BOOKING ${booking.bookingId} [Flight: ${flightNo}] — ${booking.originName} to ${booking.destName}`,
            _replyto: booking.customerEmail,
            _template: "table",
            booking_reference: booking.bookingId,
            invoice_number: booking.invoiceId,
            payment_status: `${booking.paymentPlan === "deposit25" ? "25% Deposit Paid" : "100% Paid in Full"} — LKR ${Number(booking.chargeLkr).toLocaleString()} (~$${booking.chargeUsd} USD)`,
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
            invoice_url: `${siteOrigin}/booking-confirmation/?id=${encodeURIComponent(booking.bookingId)}&flightNo=${encodeURIComponent(flightNo)}`
          })
        });
        const fsData = await fsRes.json().catch(() => null);
        if (fsRes.ok && (fsData?.success === "true" || fsData?.success === true)) {
          emailDispatchedVia = "formsubmit-auto";
        } else {
          emailNote = fsData?.message || `FormSubmit HTTP ${fsRes.status}`;
        }
      } catch (fsErr) {
        emailNote = fsErr?.message || "FormSubmit fallback failed";
      }
    }

    if (emailDispatchedVia !== "none" && env && env.DB && bookingId) {
      try {
        await env.DB.prepare(`UPDATE bookings SET email_sent_at = ? WHERE booking_id = ?`)
          .bind(new Date().toISOString(), bookingId)
          .run();
      } catch {}
    }

    // 8. Optional Instant Phone Push Notification via Telegram Bot (100% Free)
    if (env && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      const cleanPhone = String(booking.customerPhone || "").replace(/[^\d]/g, "");
      const tgText =
        `✅ *CONFIRMED BOOKING ${booking.bookingId}*\n` +
        `🧾 Invoice: \`${booking.invoiceId}\`\n` +
        `✈️ *Flight Number: ${flightNo}*\n` +
        `💳 Paid: *LKR ${Number(booking.chargeLkr).toLocaleString()} (~$${booking.chargeUsd} USD)*\n` +
        `👤 Customer: *${booking.customerName}*\n` +
        `📱 WhatsApp: ${booking.customerPhone} ([Open Chat](https://wa.me/${cleanPhone}))\n` +
        `📧 Email: ${booking.customerEmail}\n` +
        `📍 Pickup: *${booking.originName}* (${booking.flightOrHotel || "Terminal"})\n` +
        `🏁 Drop-off: *${booking.destName}* (${booking.dropoffDetail || booking.destName})\n` +
        `📅 Date & Time: *${booking.pickupDate} at ${booking.pickupTime}*\n` +
        (returnInfo ? `🔁 Return: *${returnInfo}*\n` : "") +
        `🚘 Vehicle: *${booking.vehicleLabel}* (${booking.passengersSummary})`;

      await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text: tgText,
          parse_mode: "Markdown"
        })
      });
    }

    // 9. Optional Google Sheets Webhook Sync
    if (env && env.GOOGLE_SHEET_WEBHOOK_URL) {
      try {
        await fetch(env.GOOGLE_SHEET_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(booking)
        });
      } catch {}
    }

    return new Response(
      JSON.stringify({
        ok: true,
        bookingId: booking.bookingId,
        invoiceId: booking.invoiceId,
        flightNumber: flightNo,
        dispatchedTo: dispatchedToAddress,
        emailChannel: emailDispatchedVia,
        ...(emailNote ? { emailNote } : {})
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Webhook processing failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
