/**
 * Cloudflare Pages Function: POST /api/create-payment
 * - Validates customer fields, coordinates, vehicle rates, and trip pricing server-side
 * - Initializes D1 schema once per isolate and fails closed (HTTP 503) if booking insert fails
 * - Creates a Dialog Genie Business IPG session with compact signed `redirectUrl`
 * - Falls back to Sandbox/Direct Voucher mode via in-process dispatch when GENIE_API_KEY is unset
 */

import { getBookingTokenSecret, signBookingToken } from "./_lib/booking-token.js";
import {
  ADMIN_EMAIL_DEFAULT,
  dispatchConfirmedBookingNotifications,
  getGenieBaseHost,
  isValidEmail
} from "./_lib/dispatch.js";

const USD_TO_LKR = 300;
const CMB_LAT = 7.1808;
const CMB_LNG = 79.8841;

const SRI_LANKA_BOUNDS = {
  minLat: 5.7,
  maxLat: 10.1,
  minLng: 79.3,
  maxLng: 82.1
};

const VEHICLE_RATES = {
  compact: { label: "Economy Compact Car", baseTransferUsd: 20, perKmUsd: 0.25, dailyMultiDayUsd: 52 },
  sedan: { label: "Comfort Hybrid Sedan", baseTransferUsd: 24, perKmUsd: 0.31, dailyMultiDayUsd: 68 },
  minivan: { label: "Executive KDH Mini-Van", baseTransferUsd: 34, perKmUsd: 0.39, dailyMultiDayUsd: 85 },
  hiace: { label: "Grand High-Roof KDH Van", baseTransferUsd: 40, perKmUsd: 0.45, dailyMultiDayUsd: 102 }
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

const ALLOWED_AIRPORT_HUBS = {
  "cmb-airport": { label: "Bandaranaike Int'l Airport (CMB) — Katunayake", lat: 7.1808, lng: 79.8841 },
  negombo: { label: "Negombo Beach Resort Zone (~11 km from CMB)", lat: 7.2008, lng: 79.8737 },
  katunayake: { label: "Katunayake Airport Transit Hotels (~3 km from CMB)", lat: 7.1695, lng: 79.8884 },
  waikkal: { label: "Waikkal / Kochchikade Hotels (~18 km from CMB)", lat: 7.2845, lng: 79.8452 },
  "ja-ela": { label: "Ja-Ela / Seeduwa Highway Corridor (~10 km from CMB)", lat: 7.0793, lng: 79.8919 }
};

const REQUIRED_MIGRATION_COLUMNS = [
  { name: "is_round_trip", sql: "ALTER TABLE bookings ADD COLUMN is_round_trip INTEGER DEFAULT 0" },
  { name: "return_date", sql: "ALTER TABLE bookings ADD COLUMN return_date TEXT" },
  { name: "return_time", sql: "ALTER TABLE bookings ADD COLUMN return_time TEXT" },
  { name: "flight_number", sql: "ALTER TABLE bookings ADD COLUMN flight_number TEXT" },
  { name: "dropoff_detail", sql: "ALTER TABLE bookings ADD COLUMN dropoff_detail TEXT" },
  { name: "email_sent_at", sql: "ALTER TABLE bookings ADD COLUMN email_sent_at TEXT" }
];

// Isolate-level cache keyed by D1 binding so schema init runs at most once per Worker cold start
const schemaReadyByDb = new WeakMap();

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function jsonError(error, status = 400) {
  return jsonResponse({ ok: false, error }, status);
}

function isPresent(val) {
  return val !== undefined && val !== null && String(val).trim() !== "";
}

function parseBoolean(val) {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const s = String(val || "").trim().toLowerCase();
  return s === "true" || s === "1" || s === "yes" || s === "on";
}

function isValidIsoDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isWithinSriLankaBounds(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= SRI_LANKA_BOUNDS.minLat &&
    lat <= SRI_LANKA_BOUNDS.maxLat &&
    lng >= SRI_LANKA_BOUNDS.minLng &&
    lng <= SRI_LANKA_BOUNDS.maxLng
  );
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function clampDistanceKm(km) {
  return Math.min(3500, Math.max(5, Math.round(km)));
}

function generateSixDigitCode() {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return 100000 + (buf[0] % 900000);
}

async function ensureD1Table(db) {
  if (!db) return;
  const cached = schemaReadyByDb.get(db);
  if (cached) return cached;

  const initPromise = (async () => {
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

    const tableInfo = await db.prepare("PRAGMA table_info(bookings)").all().catch(() => null);
    const existingColumns = new Set((tableInfo?.results || []).map((col) => col.name));
    if (existingColumns.size > 0) {
      for (const col of REQUIRED_MIGRATION_COLUMNS) {
        if (!existingColumns.has(col.name)) {
          await db.prepare(col.sql).run();
        }
      }
    }
  })().catch((err) => {
    schemaReadyByDb.delete(db);
    throw err;
  });

  schemaReadyByDb.set(db, initPromise);
  return initPromise;
}

/**
 * Computes driving distance (km) server-side via Google Routes v2 or OSRM,
 * returning null if both external services fail or time out.
 */
async function fetchServerRouteDistanceKm(oLat, oLng, dLat, dLng, env) {
  const mapsApiKey = String(env?.GOOGLE_MAPS_SERVER_KEY || env?.PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();

  if (mapsApiKey) {
    try {
      const gmpRes = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": mapsApiKey,
          "X-Goog-FieldMask": "routes.distanceMeters",
          Referer: "https://www.lankawayfinder.tours/"
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: oLat, longitude: oLng } } },
          destination: { location: { latLng: { latitude: dLat, longitude: dLng } } },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE"
        }),
        signal: AbortSignal.timeout(3500)
      });

      if (gmpRes.ok) {
        const gmpData = await gmpRes.json().catch(() => null);
        const meters = Number(gmpData?.routes?.[0]?.distanceMeters);
        if (Number.isFinite(meters) && meters > 0) {
          return clampDistanceKm(meters / 1000);
        }
      }
    } catch {}
  }

  try {
    const osrmRes = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=false`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (osrmRes.ok) {
      const osrmData = await osrmRes.json().catch(() => null);
      const meters = Number(osrmData?.routes?.[0]?.distance);
      if (Number.isFinite(meters) && meters > 0) {
        return clampDistanceKm(meters / 1000);
      }
    }
  } catch {}

  return null;
}

/**
 * Resolves and validates transfer coordinates and distanceKm, rejecting tampered
 * client distances below straight-line Haversine distance.
 */
async function resolveTransferDistanceKm(body, originCoords, env) {
  const hasDestLat = isPresent(body.destLat);
  const hasDestLng = isPresent(body.destLng);
  if (hasDestLat !== hasDestLng) {
    return { error: "Both destLat and destLng must be provided together." };
  }

  const hasClientDist = isPresent(body.distanceKm);
  let clientDistKm = null;
  if (hasClientDist) {
    const parsedDist = Number(body.distanceKm);
    if (!Number.isFinite(parsedDist) || parsedDist < 5 || parsedDist > 3500) {
      return { error: "Invalid distanceKm: must be a finite number between 5 and 3500." };
    }
    clientDistKm = Math.round(parsedDist);
  }

  if (hasDestLat && hasDestLng) {
    const dLat = Number(body.destLat);
    const dLng = Number(body.destLng);
    if (!isWithinSriLankaBounds(dLat, dLng)) {
      return { error: "Destination coordinates must be within Sri Lanka service bounds." };
    }

    const straightKm = haversineKm(originCoords.lat, originCoords.lng, dLat, dLng);
    const minStraightKm = Math.max(5, Math.round(straightKm * 1.0));
    if (clientDistKm !== null && clientDistKm < minStraightKm) {
      return { error: "Supplied distanceKm is below the minimum straight-line distance for this route." };
    }

    const serverRouteKm = await fetchServerRouteDistanceKm(originCoords.lat, originCoords.lng, dLat, dLng, env);
    if (serverRouteKm !== null) {
      return { distanceKm: Math.max(minStraightKm, serverRouteKm) };
    }

    const haversineFloorKm = clampDistanceKm(straightKm * 1.34);
    const finalKm = clientDistKm !== null ? clampDistanceKm(Math.max(clientDistKm, haversineFloorKm)) : haversineFloorKm;
    return { distanceKm: finalKm };
  }

  if (clientDistKm === null) {
    return { error: "distanceKm is required for transfer bookings when destination coordinates are omitted." };
  }

  return { distanceKm: clientDistKm };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const siteOrigin = url.origin || "https://lankawayfinder.tours";

  try {
    let body = {};
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        body = await request.json();
      } catch {
        return jsonError("Invalid JSON request payload.", 400);
      }
    } else {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }

    const customerName = String(body.customerName || "").trim();
    const customerEmail = String(body.customerEmail || "").trim();
    const customerPhone = String(body.customerPhone || "").trim();
    const pickupDate = String(body.pickupDate || "").trim();
    const pickupTime = String(body.pickupTime || "09:00").trim() || "09:00";

    if (!customerName || !customerEmail || !customerPhone || !pickupDate) {
      return jsonError("Please complete your Full Name, Email, WhatsApp Number, and Pickup Date.", 400);
    }

    if (!isValidEmail(customerEmail)) {
      return jsonError("Please enter a valid email address.", 400);
    }

    if (!isValidIsoDate(pickupDate)) {
      return jsonError("Please enter a valid pickup date in YYYY-MM-DD format.", 400);
    }

    const tripMode = body.tripMode === "multiday" ? "multiday" : "transfer";

    // Validate pickup coordinates / 25 km CMB airport zone geoblock
    const originKey = String(body.originKey || "cmb-airport").trim();
    const hubInfo = ALLOWED_AIRPORT_HUBS[originKey];
    let originCoords = hubInfo ? { lat: hubInfo.lat, lng: hubInfo.lng } : { lat: CMB_LAT, lng: CMB_LNG };
    let isWithin25kmAirportZone = Boolean(hubInfo);

    const hasPickupLat = isPresent(body.pickupLat);
    const hasPickupLng = isPresent(body.pickupLng);
    if (hasPickupLat !== hasPickupLng) {
      return jsonError("Both pickupLat and pickupLng must be provided together.", 400);
    }

    if (hasPickupLat && hasPickupLng) {
      const pLat = Number(body.pickupLat);
      const pLng = Number(body.pickupLng);
      if (!isWithinSriLankaBounds(pLat, pLng)) {
        return jsonError("Pickup coordinates must be within Sri Lanka service bounds.", 400);
      }
      originCoords = { lat: pLat, lng: pLng };
      const distFromCmbKm = haversineKm(CMB_LAT, CMB_LNG, pLat, pLng);
      isWithin25kmAirportZone = distFromCmbKm <= 25.0;
    }

    if (tripMode === "transfer" && !isWithin25kmAirportZone) {
      return jsonError(
        "Starting pickup for Point-to-Point transfers must be within 25 km of Bandaranaike International Airport (CMB / Katunayake / Negombo). For pickups outside this 25km zone, please choose Multi-Day Chauffeur Hire or contact dispatch on WhatsApp.",
        400
      );
    }

    const verifiedOriginName = hubInfo?.label || String(body.originName || "Bandaranaike Int'l Airport (CMB)").trim();

    // Validate vehicle tier
    const requestedTier = String(body.vehicleTier || "sedan").toLowerCase().trim();
    if (requestedTier === "suv") {
      return jsonError(
        "The Crossover SUV category is currently disabled in the booking engine. Please select Economy Compact, Comfort Hybrid Sedan, Executive KDH Mini-Van, or Grand High-Roof KDH Van.",
        400
      );
    }
    if (!VEHICLE_RATES[requestedTier]) {
      return jsonError("Invalid vehicle category selected.", 400);
    }
    const vehicleTier = requestedTier;
    const vSpec = VEHICLE_RATES[vehicleTier];

    // Safe numeric parsing for tourDays
    let tourDays = 7;
    if (isPresent(body.tourDays)) {
      const parsedDays = Number(body.tourDays);
      if (!Number.isFinite(parsedDays) || !Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 21) {
        return jsonError("Invalid tourDays: must be a whole number between 1 and 21.", 400);
      }
      tourDays = parsedDays;
    } else if (tripMode === "multiday" && (body.tourDays === null || body.tourDays === "")) {
      return jsonError("Invalid tourDays: must be a whole number between 1 and 21.", 400);
    }

    // Safe numeric parsing + coordinate verification for distanceKm
    let distanceKm = 0;
    if (tripMode === "transfer") {
      const distResult = await resolveTransferDistanceKm(body, originCoords, env);
      if (distResult.error) {
        return jsonError(distResult.error, 400);
      }
      distanceKm = distResult.distanceKm;
    } else if (isPresent(body.distanceKm)) {
      const parsedDist = Number(body.distanceKm);
      if (!Number.isFinite(parsedDist) || parsedDist < 0 || parsedDist > 3500) {
        return jsonError("Invalid distanceKm value.", 400);
      }
      distanceKm = Math.round(parsedDist);
    }

    const waypointKey = WAYPOINT_EXTRAS[body.waypointKey] !== undefined ? body.waypointKey : "none";
    const waypointExtraUsd = WAYPOINT_EXTRAS[waypointKey] || 0;

    // Validate round-trip rules
    const isRoundTrip = tripMode === "transfer" ? parseBoolean(body.isRoundTrip) : false;
    let returnDate = "";
    let returnTime = "";
    if (isRoundTrip) {
      returnDate = String(body.returnDate || "").trim();
      returnTime = String(body.returnTime || "12:00").trim() || "12:00";
      if (!returnDate || !isValidIsoDate(returnDate) || returnDate < pickupDate) {
        return jsonError("Round-trip transfers require a valid returnDate on or after pickupDate.", 400);
      }
    }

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
    const randCode = generateSixDigitCode();
    const bookingId = `LWF-${year}-${randCode}`;
    const invoiceId = `INV-${bookingId}`;
    const nowIso = new Date().toISOString();

    const rawFlight = String(body.flightNumber || body.flightNo || "").trim();
    const flightNumber = (rawFlight || (tripMode === "transfer" ? "Hotel Pickup (No Flight)" : "Multi-Day Tour")).slice(
      0,
      32
    );
    const pickupDetail = String(body.pickupDetail || body.flightOrHotel || verifiedOriginName).trim();
    const dropoffDetail = String(body.dropoffDetail || body.destName || "Sigiriya").trim();
    const passengersSummary = String(
      body.passengersSummary || (body.passengers ? `${body.passengers} Passengers` : "2 Passengers")
    ).trim();
    const specialNotes = String(body.specialNotes || body.specialRequests || "").trim();

    const hasGenieKey = Boolean(env?.GENIE_API_KEY && env.GENIE_API_KEY.trim());
    const sandboxTxId = hasGenieKey ? null : `GENIE-READY-${randCode}`;

    const bookingRecord = {
      bookingId,
      invoiceId,
      status: hasGenieKey ? "PENDING_PAYMENT" : "CONFIRMED",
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
      genieTransactionId: sandboxTxId,
      createdAt: nowIso
    };

    // 1. Save to Cloudflare D1 Database if bound (`env.DB`) — fail closed with HTTP 503 on error
    if (env?.DB) {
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
            genie_transaction_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
            bookingRecord.genieTransactionId,
            nowIso,
            nowIso
          )
          .run();
      } catch (dbErr) {
        console.error("D1 insert failed:", dbErr);
        return jsonError(
          "Booking database is temporarily unavailable. Your card was not charged; please retry or message WhatsApp dispatch.",
          503
        );
      }
    }

    const tokenSecret = getBookingTokenSecret(env);
    const sig = await signBookingToken(bookingRecord.bookingId, bookingRecord.invoiceId, tokenSecret);

    // 2. Live Dialog Genie Business IPG Session
    if (hasGenieKey) {
      const genieBaseUrl = `${getGenieBaseHost(env)}/public/v2/transactions`;
      const genieCurrency = env.GENIE_CURRENCY || "LKR";
      const genieAmountCents = genieCurrency === "USD" ? bookingRecord.chargeUsd * 100 : bookingRecord.chargeLkr * 100;

      // Compact redirectUrl strictly ?id=...&inv=...&status=VERIFYING&sig=... (<= 175 chars, under Genie 200-char limit)
      const genieRedirectParams = new URLSearchParams({
        id: bookingRecord.bookingId,
        inv: bookingRecord.invoiceId,
        status: "VERIFYING"
      });
      if (sig) {
        genieRedirectParams.set("sig", sig);
      }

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
          customerReference: `${bookingRecord.customerName} • ${bookingRecord.flightNumber} • ${bookingRecord.bookingId}`.slice(
            0,
            120
          ),
          redirectUrl,
          webhook: webhookUrl
        })
      });

      const genieData = await genieRes.json().catch(() => ({}));
      if (genieRes.ok && genieData && genieData.url) {
        if (env?.DB && genieData.id) {
          try {
            await env.DB.prepare(`UPDATE bookings SET genie_transaction_id = ? WHERE booking_id = ?`)
              .bind(String(genieData.id), bookingRecord.bookingId)
              .run();
          } catch {}
        }
        return jsonResponse({
          ok: true,
          bookingId: bookingRecord.bookingId,
          invoiceId: bookingRecord.invoiceId,
          sig,
          transactionId: genieData.id || "",
          paymentUrl: genieData.url
        });
      }

      return jsonError(
        genieData?.message || genieData?.error || `Dialog Genie gateway returned HTTP ${genieRes.status}`,
        422
      );
    }

    // 3. Sandbox / Instant Voucher Fallback (in-process notification dispatch when GENIE_API_KEY is unset)
    let dispatchOutcome = {
      emailChannel: "none",
      dispatchedTo: (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT
    };
    try {
      dispatchOutcome = await dispatchConfirmedBookingNotifications(env, bookingRecord, { siteOrigin });
    } catch (dispatchErr) {
      console.warn("Sandbox dispatch error:", dispatchErr);
    }

    const confirmParams = new URLSearchParams({
      id: bookingRecord.bookingId,
      inv: bookingRecord.invoiceId,
      status: "CONFIRMED_VOUCHER"
    });
    if (sig) {
      confirmParams.set("sig", sig);
    }
    if (dispatchOutcome.emailChannel) {
      confirmParams.set("mail", dispatchOutcome.emailChannel);
    }
    if (!env?.DB) {
      confirmParams.set("name", bookingRecord.customerName);
      confirmParams.set("email", bookingRecord.customerEmail);
      confirmParams.set("phone", bookingRecord.customerPhone);
      confirmParams.set("mode", bookingRecord.tripMode);
      confirmParams.set("days", String(bookingRecord.tourDays));
      confirmParams.set("origin", bookingRecord.originName);
      confirmParams.set("dest", bookingRecord.destName);
      confirmParams.set("waypoint", bookingRecord.waypointLabel);
      confirmParams.set("vehicle", bookingRecord.vehicleLabel);
      confirmParams.set("date", bookingRecord.pickupDate);
      confirmParams.set("time", bookingRecord.pickupTime);
      confirmParams.set("roundTrip", bookingRecord.isRoundTrip ? "1" : "0");
      confirmParams.set("returnDate", bookingRecord.returnDate);
      confirmParams.set("returnTime", bookingRecord.returnTime);
      confirmParams.set("flightNo", bookingRecord.flightNumber);
      confirmParams.set("flight", bookingRecord.flightOrHotel);
      confirmParams.set("dropoff", bookingRecord.dropoffDetail);
      confirmParams.set("pax", bookingRecord.passengersSummary);
      confirmParams.set("notes", bookingRecord.specialNotes);
      confirmParams.set("km", String(bookingRecord.distanceKm));
      confirmParams.set("duration", bookingRecord.durationText);
      confirmParams.set("plan", bookingRecord.paymentPlan);
      confirmParams.set("totalUsd", String(bookingRecord.totalUsd));
      confirmParams.set("totalLkr", String(bookingRecord.totalLkr));
      confirmParams.set("paidUsd", String(bookingRecord.chargeUsd));
      confirmParams.set("paidLkr", String(bookingRecord.chargeLkr));
    }

    const fallbackUrl = `${siteOrigin}/booking-confirmation/?${confirmParams.toString()}`;

    return jsonResponse({
      ok: true,
      bookingId: bookingRecord.bookingId,
      invoiceId: bookingRecord.invoiceId,
      sig,
      transactionId: sandboxTxId,
      paymentUrl: fallbackUrl,
      adminEmail: dispatchOutcome.dispatchedTo || (env && env.ADMIN_EMAIL) || ADMIN_EMAIL_DEFAULT,
      emailChannel: dispatchOutcome.emailChannel || "none"
    });
  } catch (err) {
    return jsonResponse({ error: err?.message || "Payment gateway initialization failed." }, 500);
  }
}
