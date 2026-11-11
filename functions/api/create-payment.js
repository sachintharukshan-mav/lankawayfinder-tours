/**
 * Cloudflare Pages Function: POST /api/create-payment
 * - Captures customer booking details
 * - Stores booking in Cloudflare D1 (`env.DB`) if bound (auto-initializes table)
 * - Creates a Dialog Genie Business IPG payment session (LKR for Starter Plan, or USD for Tourism Plan)
 * - Falls back gracefully to Sandbox/Direct Voucher mode until GENIE_API_KEY is added in Cloudflare
 */

const ADMIN_EMAIL_DEFAULT = "lankawayfinder@gmail.com";
const USD_TO_LKR = 300;

const VEHICLE_RATES = {
  compact: { label: "Economy Compact Car", baseTransferUsd: 18, perKmUsd: 0.25, dailyMultiDayUsd: 52 },
  sedan: { label: "Comfort Hybrid Sedan", baseTransferUsd: 22, perKmUsd: 0.31, dailyMultiDayUsd: 68 },
  minivan: { label: "Executive KDH Mini-Van", baseTransferUsd: 32, perKmUsd: 0.39, dailyMultiDayUsd: 85 },
  hiace: { label: "Grand High-Roof KDH Van", baseTransferUsd: 38, perKmUsd: 0.45, dailyMultiDayUsd: 102 }
};

const WAYPOINT_EXTRAS = {
  none: 0,
  pinnawala: 15,
  dambulla: 15,
  "sigiriya-stop": 22,
  "udawalawe-safari": 25,
  "galle-stop": 15,
  "train-relay": 20
};

async function ensureD1Table(db) {
  if (!db) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS bookings (
        booking_id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        status TEXT NOT NULL,
        payment_plan TEXT NOT NULL,
        trip_mode TEXT NOT NULL,
        origin_name TEXT NOT NULL,
        dest_name TEXT NOT NULL,
        waypoint_label TEXT,
        tour_days INTEGER,
        vehicle_tier TEXT NOT NULL,
        vehicle_label TEXT NOT NULL,
        distance_km INTEGER,
        duration_text TEXT,
        total_usd INTEGER NOT NULL,
        total_lkr INTEGER NOT NULL,
        charge_usd INTEGER NOT NULL,
        charge_lkr INTEGER NOT NULL,
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        customer_phone TEXT NOT NULL,
        pickup_date TEXT NOT NULL,
        pickup_time TEXT NOT NULL,
        is_round_trip INTEGER DEFAULT 0,
        return_date TEXT,
        return_time TEXT,
        flight_number TEXT,
        flight_or_hotel TEXT,
        dropoff_detail TEXT,
        passengers_summary TEXT,
        special_notes TEXT,
        genie_transaction_id TEXT,
        email_sent_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();

  const migrations = [
    "ALTER TABLE bookings ADD COLUMN is_round_trip INTEGER DEFAULT 0",
    "ALTER TABLE bookings ADD COLUMN return_date TEXT",
    "ALTER TABLE bookings ADD COLUMN return_time TEXT",
    "ALTER TABLE bookings ADD COLUMN flight_number TEXT",
    "ALTER TABLE bookings ADD COLUMN dropoff_detail TEXT",
    "ALTER TABLE bookings ADD COLUMN email_sent_at TEXT"
  ];
  for (const sql of migrations) {
    try {
      await db.prepare(sql).run();
    } catch {}
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";

  try {
    let body = {};
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      body = await request.json();
    } else {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }

    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").trim();
    const customerPhone = String(body.customerPhone || "").trim();
    const pickupDate = String(body.pickupDate || "").trim();
    const pickupTime = String(body.pickupTime || "09:00").trim();

    if (!customerName || !customerEmail || !customerPhone || !pickupDate) {
      return new Response(
        JSON.stringify({ error: "Please complete your Full Name, Email, WhatsApp Number, and Pickup Date." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const tripMode = body.tripMode === "multiday" ? "multiday" : "transfer";
    const CMB_LAT = 7.1808;
    const CMB_LNG = 79.8841;

    // Strict 25 km Geoblock from Bandaranaike International Airport (CMB) for Point-to-Point Transfers
    const allowedAirportHubs = {
      "cmb-airport": "Bandaranaike Int'l Airport (CMB) — Katunayake",
      "negombo": "Negombo Beach Resort Zone (~11 km from CMB)",
      "katunayake": "Katunayake Airport Transit Hotels (~3 km from CMB)",
      "waikkal": "Waikkal / Kochchikade Hotels (~18 km from CMB)",
      "ja-ela": "Ja-Ela / Seeduwa Highway Corridor (~10 km from CMB)"
    };

    const originKey = String(body.originKey || "cmb-airport").trim();
    let isWithin25kmAirportZone = Boolean(allowedAirportHubs[originKey]);

    if (body.pickupLat && body.pickupLng) {
      const pLat = parseFloat(body.pickupLat);
      const pLng = parseFloat(body.pickupLng);
      if (!isNaN(pLat) && !isNaN(pLng)) {
        const dLat = ((pLat - CMB_LAT) * Math.PI) / 180;
        const dLng = ((pLng - CMB_LNG) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((CMB_LAT * Math.PI) / 180) * Math.cos((pLat * Math.PI) / 180) *
          Math.sin(dLng / 2) * Math.sin(dLng / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const distKm = 6371 * c;
        isWithin25kmAirportZone = distKm <= 25.0;
      }
    }

    if (tripMode === "transfer" && !isWithin25kmAirportZone) {
      return new Response(
        JSON.stringify({
          error: "Starting pickup for Point-to-Point transfers must be within 25 km of Bandaranaike International Airport (CMB / Katunayake / Negombo). For pickups outside this 25km zone, please choose Multi-Day Chauffeur Hire or contact dispatch on WhatsApp."
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    const verifiedOriginName = allowedAirportHubs[originKey] || String(body.originName || "Bandaranaike Int'l Airport (CMB)");

    const requestedTier = String(body.vehicleTier || "sedan").toLowerCase().trim();
    if (requestedTier === "suv") {
      return new Response(
        JSON.stringify({
          error: "The Crossover SUV category is currently disabled in the booking engine. Please select Economy Compact, Comfort Hybrid Sedan, Executive KDH Mini-Van, or Grand High-Roof KDH Van."
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
    const vehicleTier = VEHICLE_RATES[requestedTier] ? requestedTier : "sedan";
    const vSpec = VEHICLE_RATES[vehicleTier];
    const tourDays = Math.min(21, Math.max(1, parseInt(body.tourDays || "7", 10)));
    const distanceKm = Math.min(3500, Math.max(1, parseInt(body.distanceKm || "148", 10)));
    const waypointKey = WAYPOINT_EXTRAS[body.waypointKey] !== undefined ? body.waypointKey : "none";
    const waypointExtraUsd = WAYPOINT_EXTRAS[waypointKey] || 0;
    const isRoundTrip = Boolean(body.isRoundTrip);
    const returnDate = isRoundTrip ? String(body.returnDate || "").trim() : "";
    const returnTime = isRoundTrip ? String(body.returnTime || "12:00").trim() : "";

    // Server-side fare calculation (synced 1:1 with frontend UI to prevent tampering)
    let totalUsd = 0;
    if (tripMode === "multiday") {
      totalUsd = Math.round(tourDays * vSpec.dailyMultiDayUsd);
    } else {
      totalUsd = Math.round(vSpec.baseTransferUsd + distanceKm * vSpec.perKmUsd + waypointExtraUsd);
      if (isRoundTrip) {
        totalUsd = Math.round(totalUsd * 1.9);
      }
    }

    const totalLkr = totalUsd * USD_TO_LKR;
    const paymentPlan = body.paymentPlan === "deposit25" ? "deposit25" : "full";
    const chargeUsd = paymentPlan === "deposit25" ? Math.max(15, Math.round(totalUsd * 0.25)) : totalUsd;
    const chargeLkr = chargeUsd * USD_TO_LKR;

    const year = new Date().getUTCFullYear();
    const randCode = Math.floor(100000 + Math.random() * 900000);
    const bookingId = `LWF-${year}-${randCode}`;
    const invoiceId = `INV-${bookingId}`;
    const nowIso = new Date().toISOString();

    const flightNumber = String(body.flightNumber || body.flightNo || "").trim() || (tripMode === "transfer" ? "Hotel Pickup (No Flight)" : "Multi-Day Tour");
    const pickupDetail = String(body.pickupDetail || body.flightOrHotel || verifiedOriginName).trim();
    const dropoffDetail = String(body.dropoffDetail || body.destName || "Sigiriya").trim();
    const passengersSummary = String(
      body.passengersSummary || (body.passengers ? `${body.passengers} Passengers` : "2 Passengers")
    ).trim();
    const specialNotes = String(body.specialNotes || body.specialRequests || "").trim();

    const bookingRecord = {
      bookingId,
      invoiceId,
      status: "PENDING_PAYMENT",
      paymentPlan,
      tripMode,
      originName: verifiedOriginName,
      destName: String(body.destName || "Sigiriya").trim(),
      waypointLabel: String(body.waypointLabel || "Direct Express Transfer").trim(),
      tourDays,
      vehicleTier,
      vehicleLabel: vSpec.label,
      distanceKm,
      durationText: String(body.durationText || "3 hrs 15 mins").trim(),
      totalUsd,
      totalLkr,
      chargeUsd,
      chargeLkr,
      customerName,
      customerEmail,
      customerPhone,
      pickupDate,
      pickupTime,
      isRoundTrip,
      returnDate,
      returnTime,
      flightNumber,
      flightOrHotel: pickupDetail,
      dropoffDetail,
      passengersSummary,
      specialNotes,
      createdAt: nowIso
    };

    // 1. Save to Cloudflare D1 Database if bound (`env.DB`)
    if (env && env.DB) {
      try {
        await ensureD1Table(env.DB);
        await env.DB.prepare(
          `INSERT INTO bookings (
            booking_id, invoice_id, status, payment_plan, trip_mode,
            origin_name, dest_name, waypoint_label, tour_days,
            vehicle_tier, vehicle_label, distance_km, duration_text,
            total_usd, total_lkr, charge_usd, charge_lkr,
            customer_name, customer_email, customer_phone,
            pickup_date, pickup_time, is_round_trip, return_date, return_time,
            flight_number, flight_or_hotel, dropoff_detail, passengers_summary, special_notes,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            bookingRecord.bookingId,
            bookingRecord.invoiceId,
            bookingRecord.status,
            bookingRecord.paymentPlan,
            bookingRecord.tripMode,
            bookingRecord.originName,
            bookingRecord.destName,
            bookingRecord.waypointLabel,
            bookingRecord.tourDays,
            bookingRecord.vehicleTier,
            bookingRecord.vehicleLabel,
            bookingRecord.distanceKm,
            bookingRecord.durationText,
            bookingRecord.totalUsd,
            bookingRecord.totalLkr,
            bookingRecord.chargeUsd,
            bookingRecord.chargeLkr,
            bookingRecord.customerName,
            bookingRecord.customerEmail,
            bookingRecord.customerPhone,
            bookingRecord.pickupDate,
            bookingRecord.pickupTime,
            bookingRecord.isRoundTrip ? 1 : 0,
            bookingRecord.returnDate,
            bookingRecord.returnTime,
            bookingRecord.flightNumber,
            bookingRecord.flightOrHotel,
            bookingRecord.dropoffDetail,
            bookingRecord.passengersSummary,
            bookingRecord.specialNotes,
            nowIso,
            nowIso
          )
          .run();
      } catch (dbErr) {
        console.error("D1 insert warning:", dbErr);
      }
    }

    // Build return confirmation URL with invoice query parameters so the receipt page always renders 100% of details
    const confirmParams = new URLSearchParams({
      id: bookingRecord.bookingId,
      inv: bookingRecord.invoiceId,
      name: bookingRecord.customerName,
      email: bookingRecord.customerEmail,
      phone: bookingRecord.customerPhone,
      mode: bookingRecord.tripMode,
      days: String(bookingRecord.tourDays),
      origin: bookingRecord.originName,
      dest: bookingRecord.destName,
      waypoint: bookingRecord.waypointLabel,
      vehicle: bookingRecord.vehicleLabel,
      date: bookingRecord.pickupDate,
      time: bookingRecord.pickupTime,
      roundTrip: bookingRecord.isRoundTrip ? "1" : "0",
      returnDate: bookingRecord.returnDate,
      returnTime: bookingRecord.returnTime,
      flightNo: bookingRecord.flightNumber,
      flight: bookingRecord.flightOrHotel,
      dropoff: bookingRecord.dropoffDetail,
      pax: bookingRecord.passengersSummary,
      notes: bookingRecord.specialNotes,
      km: String(bookingRecord.distanceKm),
      duration: bookingRecord.durationText,
      plan: bookingRecord.paymentPlan,
      totalUsd: String(bookingRecord.totalUsd),
      totalLkr: String(bookingRecord.totalLkr),
      paidUsd: String(bookingRecord.chargeUsd),
      paidLkr: String(bookingRecord.chargeLkr)
    });

    // 2. If Dialog Genie Business IPG API Key is configured in Cloudflare, create live IPG session
    if (env && env.GENIE_API_KEY) {
      const genieBaseUrl =
        env.GENIE_ENV === "sandbox"
          ? "https://api.uat.geniebiz.lk/public/v2/transactions"
          : "https://api.geniebiz.lk/public/v2/transactions";

      // Starter Plan requires LKR (in cents: amount * 100). Tourism Plan optionally supports USD.
      const genieCurrency = env.GENIE_CURRENCY || "LKR";
      const genieAmountCents = genieCurrency === "USD" ? bookingRecord.chargeUsd * 100 : bookingRecord.chargeLkr * 100;

      // Keep redirectUrl compact (< 250 chars) when D1 stores full record so payment gateway URL limits never truncate params
      const genieRedirectParams = env.DB
        ? new URLSearchParams({
            id: bookingRecord.bookingId,
            inv: bookingRecord.invoiceId,
            flightNo: bookingRecord.flightNumber,
            status: "VERIFYING"
          })
        : (() => {
            confirmParams.set("status", "VERIFYING");
            return confirmParams;
          })();

      const redirectUrl = `${siteOrigin}/booking-confirmation/?${genieRedirectParams.toString()}`;
      const webhookUrl = `${siteOrigin}/api/genie-webhook`;

      const genieRes = await fetch(genieBaseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: env.GENIE_API_KEY.trim()
        },
        body: JSON.stringify({
          amount: genieAmountCents,
          currency: genieCurrency,
          localId: bookingRecord.bookingId,
          customerReference: `${bookingRecord.customerName} • ${bookingRecord.flightNumber} • ${bookingRecord.bookingId}`.slice(0, 120),
          redirectUrl,
          webhook: webhookUrl
        })
      });

      const genieData = await genieRes.json().catch(() => ({}));
      if (genieRes.ok && genieData && genieData.url) {
        if (env.DB && genieData.id) {
          try {
            await env.DB.prepare(`UPDATE bookings SET genie_transaction_id = ? WHERE booking_id = ?`)
              .bind(String(genieData.id), bookingRecord.bookingId)
              .run();
          } catch {}
        }
        return new Response(
          JSON.stringify({
            ok: true,
            bookingId: bookingRecord.bookingId,
            invoiceId: bookingRecord.invoiceId,
            transactionId: genieData.id || "",
            paymentUrl: genieData.url
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          ok: false,
          error: genieData?.message || genieData?.error || `Dialog Genie gateway returned HTTP ${genieRes.status}`
        }),
        { status: 422, headers: { "Content-Type": "application/json" } }
      );
    }

    // 3. Sandbox / Instant Voucher Fallback (when GENIE_API_KEY is not yet added in Cloudflare settings)
    // Trigger notification webhook internally so lankawayfinder@gmail.com and customer receive pickup + flight emails
    let webhookOutcome = { emailChannel: "none", dispatchedTo: (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT };
    try {
      const whRes = await fetch(`${siteOrigin}/api/genie-webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localId: bookingRecord.bookingId,
          state: "CONFIRMED",
          transactionId: `GENIE-READY-${randCode}`,
          bookingSnapshot: bookingRecord
        })
      });
      if (whRes.ok) {
        webhookOutcome = await whRes.json().catch(() => webhookOutcome);
      }
    } catch {}

    confirmParams.set("status", "CONFIRMED_VOUCHER");
    if (webhookOutcome.emailChannel) {
      confirmParams.set("mail", webhookOutcome.emailChannel);
    }
    const fallbackUrl = `${siteOrigin}/booking-confirmation/?${confirmParams.toString()}`;

    return new Response(
      JSON.stringify({
        ok: true,
        bookingId: bookingRecord.bookingId,
        invoiceId: bookingRecord.invoiceId,
        paymentUrl: fallbackUrl,
        adminEmail: webhookOutcome.dispatchedTo || (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT,
        emailChannel: webhookOutcome.emailChannel || "none"
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err?.message || "Payment gateway initialization failed." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
