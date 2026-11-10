/**
 * Cloudflare Pages Function: GET /api/booking-status?id=LWF-2026-XXXXXX
 * Fetches live booking & invoice status from Cloudflare D1 (`env.DB`) if bound.
 */

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const bookingId = (url.searchParams.get("id") || "").trim();

  if (!bookingId) {
    return new Response(JSON.stringify({ error: "Missing booking id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  if (env && env.DB) {
    try {
      const row = await env.DB.prepare(`SELECT * FROM bookings WHERE booking_id = ?`).bind(bookingId).first();
      if (row) {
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
      }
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
