/**
 * Cloudflare Pages Function: GET /api/booking-status?id=LWF-2026-XXXXXX
 * Fetches live booking & invoice status from Cloudflare D1 (`env.DB`).
 * If status is still PENDING_PAYMENT and a Dialog Genie transaction ID exists,
 * queries api.geniebiz.lk in real time, updates D1, and triggers idempotent email webhook if CONFIRMED.
 */

function isPaidGenieState(rawState) {
  const s = String(rawState || "").toUpperCase().trim();
  return s === "CONFIRMED" || s === "COMPLETED" || s === "PAID" || s === "CAPTURED" || s === "SETTLED";
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";
  const bookingId = (url.searchParams.get("id") || "").trim();

  if (!bookingId) {
    return new Response(JSON.stringify({ error: "Missing booking id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  if (env && env.DB) {
    try {
      let row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
      if (!row) {
        return new Response(JSON.stringify({ ok: false, note: "Booking record not found" }), {
          status: 404,
          headers: { "Content-Type": "application/json" }
        });
      }

      // Live Dialog Genie verification if redirect beat the asynchronous webhook
      if (row.status === "PENDING_PAYMENT" && row.genie_transaction_id && env.GENIE_API_KEY) {
        try {
          const genieBaseHost =
            env.GENIE_ENV === "sandbox" ? "https://api.uat.geniebiz.lk" : "https://api.geniebiz.lk";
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
            if (isPaidGenieState(liveState)) {
              await env.DB.prepare(`UPDATE bookings SET status = 'CONFIRMED', updated_at = ? WHERE booking_id = ?`)
                .bind(new Date().toISOString(), bookingId)
                .run();
              row = (await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first()) || row;

              // Trigger idempotent email dispatch if webhook hasn't sent yet
              if (!row.email_sent_at) {
                try {
                  await fetch(`${siteOrigin}/api/genie-webhook`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      localId: row.booking_id,
                      transactionId: row.genie_transaction_id,
                      state: "CONFIRMED"
                    })
                  });
                } catch {}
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

      return new Response(
        JSON.stringify({
          ok: true,
          booking: {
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
          }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: err?.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  }

  return new Response(JSON.stringify({ ok: false, note: "No D1 database bound or record not found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" }
  });
}
