/**
 * Cloudflare Pages Function: POST /api/genie-webhook
 * - Receives Dialog Genie Business IPG payment confirmation webhook
 * - Updates booking status in Cloudflare D1 (`env.DB`) to CONFIRMED
 * - Sends Confirmed Booking Dispatch Email to lankawayfinder@gmail.com (via Resend free tier)
 * - Sends Official Paid HTML Tax Invoice & Chauffeur Voucher to the Customer's email
 * - Sends Instant Phone Push Notification via Telegram Bot (if TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID set)
 */

const ADMIN_EMAIL_DEFAULT = "lankawayfinder@gmail.com";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildAdminDispatchEmailHtml(b, siteOrigin) {
  const cleanPhoneDigits = String(b.customerPhone || "").replace(/[^\d]/g, "");
  const waCustomerLink = `https://wa.me/${cleanPhoneDigits}?text=${encodeURIComponent(
    `Hi ${b.customerName}! Thank you for your confirmed booking (${b.bookingId}) with LankaWayfinder. Here are your chauffeur dispatch details for ${b.pickupDate}:`
  )}`;
  const gmapsRouteUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    b.originName + ", Sri Lanka"
  )}&destination=${encodeURIComponent(b.destName + ", Sri Lanka")}&travelmode=driving`;
  const balanceUsd = Math.max(0, Number(b.totalUsd) - Number(b.chargeUsd));
  const balanceLkr = Math.max(0, Number(b.totalLkr) - Number(b.chargeLkr));

  return `
  <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:0 auto;border:2px solid #16252B;border-radius:12px;overflow:hidden;background:#FFFFFF;color:#16252B;">
    <div style="background:#16252B;color:#FFFFFF;padding:20px 24px;">
      <div style="font-size:12px;font-weight:800;color:#F3B755;text-transform:uppercase;letter-spacing:0.06em;">
        LankaWayfinder Chauffeur Dispatch Desk • Confirmed Booking
      </div>
      <h2 style="margin:6px 0 0 0;font-size:22px;color:#FFFFFF;">
        New Confirmed Booking: ${escapeHtml(b.bookingId)}
      </h2>
      <p style="margin:4px 0 0 0;font-size:14px;color:#CBD5E1;">
        Invoice: <strong>${escapeHtml(b.invoiceId)}</strong> • Dialog Genie Tx: <strong>${escapeHtml(b.genieTransactionId || "VERIFIED")}</strong>
      </p>
    </div>

    <div style="padding:24px;">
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
        1. Customer Contact Info
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:150px;">Customer Name:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Customer Email:</td><td style="padding:5px 0;"><a href="mailto:${escapeHtml(b.customerEmail)}" style="color:#0B57D0;font-weight:600;">${escapeHtml(b.customerEmail)}</a></td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">WhatsApp / Phone:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.customerPhone)} &nbsp; <a href="${waCustomerLink}" style="background:#10B981;color:#FFFFFF;text-decoration:none;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;">Open Chat in WhatsApp &rarr;</a></td></tr>
      </table>

      <h3 style="font-size:15px;text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid #E2DFD9;padding-bottom:6px;margin:0 0 12px 0;">
        2. Route, Vehicle &amp; Pickup Schedule
      </h3>
      <table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:20px;">
        <tr><td style="padding:5px 0;color:#5C6B73;width:150px;">Service Mode:</td><td style="padding:5px 0;font-weight:700;">${b.tripMode === "multiday" ? `${b.tourDays}-Day Private Chauffeur Tour (Vehicle + Driver Only)` : "Point-to-Point Private Transfer"}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Stopover / Addon:</td><td style="padding:5px 0;">${escapeHtml(b.waypointLabel || "None")}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Flight / Hotel:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.flightOrHotel || "Not specified")}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Vehicle Category:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.vehicleLabel)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Passengers &amp; Bags:</td><td style="padding:5px 0;">${escapeHtml(b.passengersSummary)}</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Est. Distance:</td><td style="padding:5px 0;">${escapeHtml(b.distanceKm)} km (${escapeHtml(b.durationText)})</td></tr>
        <tr><td style="padding:5px 0;color:#5C6B73;">Special Notes:</td><td style="padding:5px 0;">${escapeHtml(b.specialNotes || "None")}</td></tr>
      </table>

      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:16px;">
        <a href="${waCustomerLink}" style="background:#0E6A3B;color:#FFFFFF;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;">
          Message Customer on WhatsApp
        </a>
        <a href="${gmapsRouteUrl}" style="background:#16252B;color:#F3B755;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;">
          Open Route in Google Maps
        </a>
        <a href="${siteOrigin}/booking-confirmation/?id=${encodeURIComponent(b.bookingId)}" style="background:#F3EFEA;color:#16252B;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;font-size:14px;border:1px solid #C8C4BC;">
          View Customer Invoice
        </a>
      </div>
    </div>
  </div>`;
}

function buildCustomerInvoiceEmailHtml(b, siteOrigin) {
  const balanceUsd = Math.max(0, Number(b.totalUsd) - Number(b.chargeUsd));
  const balanceLkr = Math.max(0, Number(b.totalLkr) - Number(b.chargeLkr));
  const invoiceLink = `${siteOrigin}/booking-confirmation/?id=${encodeURIComponent(b.bookingId)}&inv=${encodeURIComponent(
    b.invoiceId
  )}&name=${encodeURIComponent(b.customerName)}&email=${encodeURIComponent(b.customerEmail)}&phone=${encodeURIComponent(
    b.customerPhone
  )}&origin=${encodeURIComponent(b.originName)}&dest=${encodeURIComponent(b.destName)}&vehicle=${encodeURIComponent(
    b.vehicleLabel
  )}&date=${encodeURIComponent(b.pickupDate)}&time=${encodeURIComponent(b.pickupTime)}&totalUsd=${b.totalUsd}&totalLkr=${
    b.totalLkr
  }&paidUsd=${b.chargeUsd}&paidLkr=${b.chargeLkr}&status=PAID`;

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
        Thank you for booking your private vehicle and licensed chauffeur with <strong>LankaWayfinder</strong>. Below is your official invoice and dispatch voucher.
      </p>

      <div style="background:#FAF8F5;border:1px solid #E2DFD9;border-radius:10px;padding:16px;margin-bottom:20px;">
        <table style="width:100%;font-size:14px;border-collapse:collapse;">
          <tr><td style="padding:5px 0;color:#5C6B73;width:165px;">Booking Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.bookingId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Invoice Number:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.invoiceId)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Dialog Genie Reference:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.genieTransactionId || "CONFIRMED")}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Location:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.originName)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Drop-off Destination:</td><td style="padding:5px 0;font-weight:700;">${escapeHtml(b.destName)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Pickup Date &amp; Time:</td><td style="padding:5px 0;font-weight:800;color:#B26A06;">${escapeHtml(b.pickupDate)} at ${escapeHtml(b.pickupTime)}</td></tr>
          <tr><td style="padding:5px 0;color:#5C6B73;">Flight / Pickup Note:</td><td style="padding:5px 0;">${escapeHtml(b.flightOrHotel || "Standard Pickup")}</td></tr>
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
          `Hi LankaWayfinder Dispatch, here is my confirmed booking voucher ${b.bookingId} (${b.originName} to ${b.destName} on ${b.pickupDate}).`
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

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";
  const adminEmail = (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT;

  try {
    const payload = await request.json();
    const bookingId = String(payload.localId || payload.bookingId || "").trim();
    const genieTxId = String(payload.transactionId || payload.id || "GENIE-VERIFIED").trim();
    const state = String(payload.state || payload.status || "CONFIRMED").toUpperCase();

    if (!bookingId) {
      return new Response(JSON.stringify({ error: "Missing localId / bookingId" }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    let booking = payload.bookingSnapshot || null;

    // 1. Update & Retrieve Booking from Cloudflare D1 (`env.DB`) if bound
    if (env && env.DB) {
      try {
        const newStatus = state.includes("CONFIRM") || state.includes("SUCCESS") || state === "PAID" ? "CONFIRMED" : state;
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
            flightOrHotel: row.flight_or_hotel,
            passengersSummary: row.passengers_summary,
            specialNotes: row.special_notes,
            genieTransactionId: row.genie_transaction_id
          };
        }
      } catch (dbErr) {
        console.error("D1 webhook update error:", dbErr);
      }
    }

    if (!booking) {
      return new Response(JSON.stringify({ ok: true, note: "Booking updated (no snapshot found)" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    booking.genieTransactionId = genieTxId;

    // 2. Send Automated Emails via Resend API (Free Tier: 3,000 emails/mo) if RESEND_API_KEY is configured
    if (env && env.RESEND_API_KEY) {
      const senderEmail = env.SENDER_EMAIL || "LankaWayfinder Bookings <bookings@lankawayfinder.tours>";

      // 2a. Send Confirmed Booking Sheet to Owner (`lankawayfinder@gmail.com`)
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.RESEND_API_KEY}`
        },
        body: JSON.stringify({
          from: senderEmail,
          to: [adminEmail],
          reply_to: booking.customerEmail,
          subject: `✅ CONFIRMED BOOKING ${booking.bookingId}: ${booking.originName} -> ${booking.destName} (LKR ${Number(
            booking.chargeLkr
          ).toLocaleString()} / $${booking.chargeUsd} USD)`,
          html: buildAdminDispatchEmailHtml(booking, siteOrigin)
        })
      });

      // 2b. Send Official Paid Tax Invoice & Voucher Email to Customer
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.RESEND_API_KEY}`
        },
        body: JSON.stringify({
          from: senderEmail,
          to: [booking.customerEmail],
          cc: [adminEmail],
          reply_to: adminEmail,
          subject: `Your Official Invoice & Chauffeur Voucher (${booking.invoiceId}) — LankaWayfinder.tours`,
          html: buildCustomerInvoiceEmailHtml(booking, siteOrigin)
        })
      });
    }

    // 3. Optional Instant Phone Push Notification via Telegram Bot (100% Free)
    if (env && env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      const cleanPhone = String(booking.customerPhone || "").replace(/[^\d]/g, "");
      const tgText =
        `✅ *CONFIRMED BOOKING ${booking.bookingId}*\n` +
        `🧾 Invoice: \`${booking.invoiceId}\`\n` +
        `💳 Paid: *LKR ${Number(booking.chargeLkr).toLocaleString()} (~$${booking.chargeUsd} USD)*\n` +
        `👤 Customer: *${booking.customerName}*\n` +
        `📱 WhatsApp: ${booking.customerPhone} ([Open Chat](https://wa.me/${cleanPhone}))\n` +
        `📧 Email: ${booking.customerEmail}\n` +
        `📍 Route: *${booking.originName} → ${booking.destName}*\n` +
        `📅 Pickup: *${booking.pickupDate} at ${booking.pickupTime}*\n` +
        `✈️ Flight/Hotel: ${booking.flightOrHotel || "N/A"}\n` +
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

    // 4. Optional Google Sheets Webhook Sync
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
        dispatchedTo: adminEmail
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
