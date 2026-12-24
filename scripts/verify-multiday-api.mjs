#!/usr/bin/env node
/**
 * scripts/verify-multiday-api.mjs
 * Contract & integration test suite for Multi-Day Private Chauffeur (3-14 days)
 * backend APIs:
 * - functions/api/_lib/google-maps.js (collapseConsecutiveStops, buildMultiStopRouteCacheKey)
 * - functions/api/route-directions.js (multi-stop Essentials <= 10 intermediates batching, cache, OSRM fallback, GET compat)
 * - functions/api/create-payment.js (multiday validation, $60/$80/$115/$130 pricing, D1 persistence, transfer non-regression)
 * - functions/api/_lib/dispatch.js (Tour End Date, Tour Circuit, pre-line Special Instructions, round-trip non-regression)
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";

import * as googleMapsLib from "../functions/api/_lib/google-maps.js";
import * as routeDirectionsHandler from "../functions/api/route-directions.js";
import * as createPaymentHandler from "../functions/api/create-payment.js";
import * as cancelBookingHandler from "../functions/api/cancel-booking.js";
import * as bookingStatusHandler from "../functions/api/booking-status.js";
import * as genieWebhookHandler from "../functions/api/genie-webhook.js";
import * as exchangeRateHandler from "../functions/api/exchange-rate.js";
import { signBookingToken } from "../functions/api/_lib/booking-token.js";
import { MultidayItineraryController, PICKUP_SLOT_INDEX, addIsoDays } from "../src/scripts/multiday-itinerary.ts";

const ROOT_DIR = process.cwd();
const ORIGIN = "https://www.lankawayfinder.tours";
const TEST_TOKEN_SECRET = "test_booking_hmac_secret_key_for_multiday_suite";

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`[FAIL] ${name}`);
    console.error(`       ${err?.stack || err}`);
  }
}

function normalizeSqlParam(value) {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

function createInMemoryD1() {
  const sqliteDb = new DatabaseSync(":memory:");
  const schemaPath = path.join(ROOT_DIR, "schema.sql");
  if (fs.existsSync(schemaPath)) {
    sqliteDb.exec(fs.readFileSync(schemaPath, "utf8"));
  }
  return {
    sqliteDb,
    prepare(sql) {
      let boundArgs = [];
      const stmtApi = {
        bind(...args) {
          boundArgs = args.map(normalizeSqlParam);
          return stmtApi;
        },
        async first(colName) {
          const stmt = sqliteDb.prepare(sql);
          const row = stmt.get(...boundArgs);
          if (row === undefined) return null;
          if (colName) return row[colName] ?? null;
          return { ...row };
        },
        async all() {
          const stmt = sqliteDb.prepare(sql);
          const results = stmt.all(...boundArgs).map((r) => ({ ...r }));
          return { success: true, results };
        },
        async run() {
          const stmt = sqliteDb.prepare(sql);
          const info = stmt.run(...boundArgs);
          return {
            success: true,
            meta: {
              changes: Number(info.changes || 0),
              last_row_id: Number(info.lastInsertRowid || 0)
            }
          };
        }
      };
      return stmtApi;
    }
  };
}

function encodePolyline(points) {
  let prevLat = 0;
  let prevLng = 0;
  let out = "";
  const encodeSigned = (num) => {
    let v = num < 0 ? ~(num << 1) : num << 1;
    let s = "";
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    s += String.fromCharCode(v + 63);
    return s;
  };
  for (const [lat, lng] of points) {
    const iLat = Math.round(lat * 1e5);
    const iLng = Math.round(lng * 1e5);
    out += encodeSigned(iLat - prevLat);
    out += encodeSigned(iLng - prevLng);
    prevLat = iLat;
    prevLng = iLng;
  }
  return out;
}

function getColomboDateOffset(daysOffset) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Colombo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  const baseMs = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day));
  return new Date(baseMs + daysOffset * 86400000).toISOString().slice(0, 10);
}

function makeStops(count, { offset = 0 } = {}) {
  const catalog = [
    { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
    { name: "Negombo Lagoon", lat: 7.2008, lng: 79.8737 },
    { name: "Dambulla Cave Temple", lat: 7.8567, lng: 80.6492 },
    { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
    { name: "Polonnaruwa Ancient City", lat: 7.9403, lng: 81.0188 },
    { name: "Habarana Junction", lat: 8.0399, lng: 80.7555 },
    { name: "Anuradhapura Sacred City", lat: 8.3114, lng: 80.4037 },
    { name: "Kandy Tooth Relic", lat: 7.2906, lng: 80.6337 },
    { name: "Nuwara Eliya Town", lat: 6.9497, lng: 80.7891 },
    { name: "Ella Nine Arch Bridge", lat: 6.8667, lng: 81.0466 },
    { name: "Yala National Park Gate", lat: 6.2792, lng: 81.2877 },
    { name: "Tangalle Bay", lat: 6.0242, lng: 80.7941 },
    { name: "Mirissa Whale Harbor", lat: 5.9483, lng: 80.4716 },
    { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
  ];
  const out = [];
  for (let i = 0; i < count; i++) {
    const base = catalog[(i + offset) % catalog.length];
    out.push({ ...base });
  }
  return out;
}

function buildMultidayPayload({
  startOffset = 10,
  tourDays = 5,
  endOffset = startOffset + tourDays - 1,
  vehicleTier = "sedan",
  passengers = 2,
  stops = null,
  omitEndDate = false,
  omitReturnDate = false,
  specialNotes = "Child seat needed on Day 1."
} = {}) {
  const pickupDate = getColomboDateOffset(startOffset);
  const endDate = getColomboDateOffset(endOffset);
  const rawStops = stops || makeStops(tourDays);
  const multidayStops = rawStops.map((s, idx) => ({
    day: idx + 1,
    date: getColomboDateOffset(startOffset + idx),
    name: s.name,
    lat: s.lat,
    lng: s.lng
  }));

  const payload = {
    tripMode: "multiday",
    tourDays,
    vehicleTier,
    passengers,
    pickupDate,
    pickupTime: "09:00",
    customerName: "Anura Perera",
    customerEmail: "anura@example.com",
    customerPhone: "+94771234567",
    originName: multidayStops[0]?.name || "CMB Airport",
    destName: multidayStops[multidayStops.length - 1]?.name || "Galle Fort",
    multidayStops,
    specialNotes
  };
  if (!omitEndDate) payload.endDate = endDate;
  if (!omitReturnDate) payload.returnDate = endDate;
  return payload;
}

function makeMapsPostRequest(pathname, body) {
  return new Request(`${ORIGIN}${pathname}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: ORIGIN,
      Referer: `${ORIGIN}/getting-around/`
    },
    body: JSON.stringify(body)
  });
}

function makeMapsGetRequest(pathnameAndQuery) {
  return new Request(`${ORIGIN}${pathnameAndQuery}`, {
    method: "GET",
    headers: {
      Origin: ORIGIN,
      Referer: `${ORIGIN}/getting-around/`
    }
  });
}

async function runSuite() {
  console.log("================================================================");
  console.log("   LANKAWAYFINDER.TOURS — MULTI-DAY API CONTRACT SUITE          ");
  console.log("================================================================\n");

  const originalFetch = globalThis.fetch;

  try {
    await test("1.1 collapseConsecutiveStops deduplicates adjacent equal points and preserves returns", () => {
      assert.equal(typeof googleMapsLib.collapseConsecutiveStops, "function", "collapseConsecutiveStops must be exported");

      const collapsedSame = googleMapsLib.collapseConsecutiveStops(
        [
          { lat: 7.95701, lng: 80.76031 },
          { lat: 7.95702, lng: 80.76032 }
        ],
        4
      );
      assert.equal(collapsedSame.length, 1);

      const collapsedLoop = googleMapsLib.collapseConsecutiveStops(
        [
          { lat: 7.1808, lng: 79.8841 },
          { lat: 7.95701, lng: 80.76031 },
          { lat: 7.95703, lng: 80.76034 },
          { lat: 7.2906, lng: 80.6337 },
          { lat: 7.18082, lng: 79.88411 }
        ],
        4
      );
      assert.equal(collapsedLoop.length, 4);
      assert.ok(Math.abs(collapsedLoop[0].lat - 7.1808) < 1e-4);
      assert.ok(Math.abs(collapsedLoop[3].lat - 7.18082) < 1e-4);
    });

    await test("1.2 buildMultiStopRouteCacheKey returns deterministic routes:v2:<32-char sha256 hex>", async () => {
      assert.equal(typeof googleMapsLib.buildMultiStopRouteCacheKey, "function", "buildMultiStopRouteCacheKey must be exported");

      const keyA = await googleMapsLib.buildMultiStopRouteCacheKey([
        { lat: 7.18081, lng: 79.88411 },
        { lat: 7.95701, lng: 80.76031 }
      ]);
      const keyB = await googleMapsLib.buildMultiStopRouteCacheKey([
        { lat: 7.18082, lng: 79.88412 },
        { lat: 7.95702, lng: 80.76032 }
      ]);
      const keyReversed = await googleMapsLib.buildMultiStopRouteCacheKey([
        { lat: 7.95701, lng: 80.76031 },
        { lat: 7.18081, lng: 79.88411 }
      ]);

      assert.match(keyA, /^routes:v2:[0-9a-f]{32}$/);
      assert.equal(keyA, keyB);
      assert.notEqual(keyA, keyReversed);
    });

    await test("2.1 POST /api/route-directions rejects invalid stops arrays and out-of-bounds points with 400", async () => {
      const env = { GOOGLE_MAPS_SERVER_KEY: "test-key" };
      const badPayloads = [
        { stops: [] },
        { stops: [{ lat: 7.1808, lng: 79.8841 }] },
        { stops: [...makeStops(14), { lat: 6.4258, lng: 79.9999 }, { lat: 6.3, lng: 80.1 }, { lat: 7.1808, lng: 79.8841 }] },
        { stops: "not-an-array" },
        { stops: [{ lat: 7.1808, lng: 79.8841 }, { lat: 12.5, lng: 80.0 }] },
        { stops: [{ lat: 7.1808, lng: 79.8841 }, { lat: "bad", lng: 80.0 }] }
      ];

      for (const body of badPayloads) {
        const res = await routeDirectionsHandler.onRequest({
          request: makeMapsPostRequest("/api/route-directions", body),
          env
        });
        assert.equal(res.status, 400, `Expected 400 for payload ${JSON.stringify(body).slice(0, 80)}`);
      }
    });

    await test("2.2 POST /api/route-directions returns instant same-base-local (0 upstream calls) when collapsed < 2", async () => {
      let fetchCalls = 0;
      globalThis.fetch = async () => {
        fetchCalls++;
        throw new Error("Should not make upstream API calls for same-base-local");
      };

      const res = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", {
          stops: [
            { lat: 7.95701, lng: 80.76031 },
            { lat: 7.95702, lng: 80.76032 },
            { lat: 7.95703, lng: 80.76033 }
          ]
        }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(fetchCalls, 0);
      assert.equal(data.ok, true);
      assert.equal(data.provider, "same-base-local");
      assert.equal(data.cacheStatus, "SKIP");
      assert.equal(data.batches, 0);
      assert.equal(data.collapsedStopCount, 1);
      assert.equal(data.distanceKm, 0);
      assert.equal(data.durationMins, 0);
      assert.deepEqual(data.legs, []);
      assert.equal(data.coordinates.length, 2);
    });

    await test("2.3 POST /api/route-directions batches 14 unique stops into <= 10 intermediates, stitches without seam dupes, and caches HIT", async () => {
      const capturedGoogleRequests = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u.includes("routes.googleapis.com/directions/v2:computeRoutes")) {
          const parsedBody = JSON.parse(init.body);
          capturedGoogleRequests.push({
            headers: init.headers,
            body: parsedBody
          });

          const batchIdx = capturedGoogleRequests.length;
          if (batchIdx === 1) {
            const pts = [
              [7.1808, 79.8841],
              [7.8567, 80.6492],
              [6.0242, 80.7941]
            ];
            return new Response(
              JSON.stringify({
                routes: [
                  {
                    distanceMeters: 620000,
                    duration: "36000s",
                    polyline: { encodedPolyline: encodePolyline(pts) },
                    legs: Array.from({ length: 11 }, () => ({ distanceMeters: 56364, duration: "3273s" }))
                  }
                ]
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }

          const pts = [
            [6.0242, 80.7941],
            [5.9483, 80.4716],
            [6.0269, 80.2170]
          ];
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 95000,
                  duration: "5400s",
                  polyline: { encodedPolyline: encodePolyline(pts) },
                  legs: [
                    { distanceMeters: 52000, duration: "3000s" },
                    { distanceMeters: 43000, duration: "2400s" }
                  ]
                }
              ]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${u}`);
      };

      const fourteenStops = makeStops(14);
      const res1 = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: fourteenStops }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });

      assert.equal(res1.status, 200);
      const data1 = await res1.json();

      assert.equal(capturedGoogleRequests.length, 2, "14 stops must split into exactly 2 Google batches");
      assert.equal(capturedGoogleRequests[0].body.intermediates.length, 10, "Batch 1 must have exactly 10 intermediates");
      assert.equal(capturedGoogleRequests[1].body.intermediates.length, 1, "Batch 2 must have exactly 1 intermediate");

      for (const req of capturedGoogleRequests) {
        assert.equal(req.body.travelMode, "DRIVE");
        assert.equal(req.body.routingPreference, "TRAFFIC_UNAWARE");
        assert.equal(req.body.polylineQuality, "HIGH_QUALITY");
        assert.ok(req.body.intermediates.length <= 10, "intermediates.length must NEVER exceed 10");
        assert.equal(
          req.headers["X-Goog-FieldMask"],
          "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.distanceMeters,routes.legs.duration"
        );
      }

      assert.equal(data1.ok, true);
      assert.equal(data1.provider, "google-routes-v2");
      assert.equal(data1.cacheStatus, "MISS");
      assert.equal(data1.batches, 2);
      assert.equal(data1.collapsedStopCount, 14);
      assert.equal(data1.distanceKm, 715);
      assert.equal(data1.durationMins, 690);
      assert.equal(data1.legs.length, 13);
      assert.equal(data1.coordinates.length, 5, "Seam coordinate [6.0242, 80.7941] must appear only once");

      // Repeat exact 14 stops -> cache HIT with 0 additional upstream calls
      const res2 = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: fourteenStops }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res2.status, 200);
      const data2 = await res2.json();
      assert.equal(capturedGoogleRequests.length, 2, "Cache HIT must make 0 additional upstream requests");
      assert.equal(data2.cacheStatus, "HIT");
      assert.equal(data2.distanceKm, 715);

      // 12 unique stops -> 1 batch (10 intermediates), then 14 stops with 2 consecutive dups collapsing to same 12 -> cache HIT
      const countBefore12 = capturedGoogleRequests.length;
      const twelveStops = makeStops(12);
      const res12 = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: twelveStops }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res12.status, 200);
      const data12 = await res12.json();
      assert.equal(capturedGoogleRequests.length, countBefore12 + 1, "12 unique stops must use exactly 1 batch");
      assert.equal(capturedGoogleRequests[countBefore12].body.intermediates.length, 10);
      assert.equal(data12.batches, 1);
      assert.equal(data12.cacheStatus, "MISS");

      const twelveWithDups = [twelveStops[0], { ...twelveStops[0] }, ...twelveStops.slice(1, 5), { ...twelveStops[4] }, ...twelveStops.slice(5)];
      assert.equal(twelveWithDups.length, 14);
      const res12Hit = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: twelveWithDups }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res12Hit.status, 200);
      const data12Hit = await res12Hit.json();
      assert.equal(capturedGoogleRequests.length, countBefore12 + 1, "Collapsed duplicate stops must hit cache with 0 upstream calls");
      assert.equal(data12Hit.cacheStatus, "HIT");
      assert.equal(data12Hit.collapsedStopCount, 12);

      // 13 unique stops -> 2 batches (batch 1 has 10 intermediates, batch 2 has 0 intermediates)
      const countBefore13 = capturedGoogleRequests.length;
      const thirteenStops = makeStops(13);
      const res13 = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: thirteenStops }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res13.status, 200);
      const data13 = await res13.json();
      assert.equal(capturedGoogleRequests.length, countBefore13 + 2);
      assert.equal(capturedGoogleRequests[countBefore13].body.intermediates.length, 10);
      assert.equal(capturedGoogleRequests[countBefore13 + 1].body.intermediates, undefined);
      assert.equal(data13.batches, 2);
      assert.equal(data13.collapsedStopCount, 13);
    });

    await test("2.4 POST /api/route-directions falls back to OSRM multi-waypoint when Google key is unset or upstream fails", async () => {
      const osrmUrls = [];
      globalThis.fetch = async (url) => {
        const u = String(url);
        if (u.includes("routes.googleapis.com")) {
          return new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429 });
        }
        if (u.includes("router.project-osrm.org/route/v1/driving/")) {
          osrmUrls.push(u);
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distance: 148000,
                  duration: 11700,
                  geometry: {
                    coordinates: [
                      [79.8841, 7.1808],
                      [80.6337, 7.2906],
                      [80.7603, 7.9570]
                    ]
                  },
                  legs: [
                    { distance: 90000, duration: 7200 },
                    { distance: 58000, duration: 4500 }
                  ]
                }
              ]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch: ${u}`);
      };

      const threeStops = [
        { lat: 7.1808, lng: 79.8841 },
        { lat: 7.2916, lng: 80.6347 },
        { lat: 7.9580, lng: 80.7613 }
      ];

      const resErr = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: threeStops }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(resErr.status, 200);
      const dataErr = await resErr.json();
      assert.equal(dataErr.ok, true);
      assert.equal(dataErr.provider, "osrm-fallback");
      assert.equal(dataErr.distanceKm, 148);
      assert.equal(dataErr.durationMins, 195);
      assert.equal(dataErr.legs.length, 2);
      assert.equal(dataErr.coordinates.length, 3);
      assert.equal(osrmUrls.length, 1);

      const threeStopsNoKey = [
        { lat: 7.1808, lng: 79.8841 },
        { lat: 6.9497, lng: 80.7891 },
        { lat: 6.0269, lng: 80.2170 }
      ];
      const resNoKey = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: threeStopsNoKey }),
        env: {}
      });
      assert.equal(resNoKey.status, 200);
      const dataNoKey = await resNoKey.json();
      assert.equal(dataNoKey.ok, true);
      assert.equal(dataNoKey.provider, "osrm-fallback");
      assert.equal(dataNoKey.distanceKm, 148);
      assert.equal(osrmUrls.length, 2);
    });

    await test("2.5 GET /api/route-directions?originLat&originLng&destLat&destLng single-pair transfer contract stays intact", async () => {
      let calledSinglePair = 0;
      globalThis.fetch = async (url, init) => {
        if (String(url).includes("routes.googleapis.com/directions/v2:computeRoutes")) {
          calledSinglePair++;
          const body = JSON.parse(init.body);
          assert.equal(body.intermediates, undefined, "Single-pair route must not include intermediates");
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 148000,
                  duration: "11700s",
                  polyline: { encodedPolyline: encodePolyline([[7.1808, 79.8841], [7.957, 80.7603]]) }
                }
              ]
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      const res = await routeDirectionsHandler.onRequest({
        request: makeMapsGetRequest(
          "/api/route-directions?originLat=7.1808&originLng=79.8841&destLat=7.9570&destLng=80.7603"
        ),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(calledSinglePair, 1);
      assert.equal(data.provider, "google_routes");
      assert.equal(data.distanceKm, 148);
      assert.equal(data.durationMins, 195);
      assert.equal(data.coordinates.length, 2);
    });

    await test("3.1 POST /api/create-payment rejects invalid multiday tourDays, endDate, and multidayStops with 400", async () => {
      const d1 = createInMemoryD1();
      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const invalidPayloads = [
        buildMultidayPayload({ tourDays: 2, endOffset: 11 }),
        buildMultidayPayload({ tourDays: 15, endOffset: 24 }),
        buildMultidayPayload({ startOffset: 10, tourDays: 5, endOffset: 8 }),
        buildMultidayPayload({ startOffset: 10, tourDays: 5, endOffset: 15 }),
        { ...buildMultidayPayload({ tourDays: 5 }), returnDate: getColomboDateOffset(16) },
        buildMultidayPayload({ tourDays: 5, stops: makeStops(4) }),
        buildMultidayPayload({
          tourDays: 3,
          stops: [
            { name: "CMB", lat: 7.1808, lng: 79.8841 },
            { name: "Kandy", lat: null, lng: null },
            { name: "Galle", lat: 6.0269, lng: 80.217 }
          ]
        }),
        buildMultidayPayload({
          tourDays: 3,
          stops: [
            { name: "CMB", lat: 7.1808, lng: 79.8841 },
            { name: "Outside", lat: 13.08, lng: 80.27 },
            { name: "Galle", lat: 6.0269, lng: 80.217 }
          ]
        })
      ];

      for (const body of invalidPayloads) {
        const res = await createPaymentHandler.onRequestPost({
          request: makeMapsPostRequest("/api/create-payment", body),
          env
        });
        assert.equal(res.status, 400, `Expected 400 for invalid multiday payload (tourDays=${body.tourDays}, endDate=${body.endDate})`);
      }
    });

    await test("3.2 POST /api/create-payment enforces $60/$80/$115/$130 daily rates across 3..14 days & persists D1 cleanly", async () => {
      const d1 = createInMemoryD1();
      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const fiveDayStops = makeStops(5);
      globalThis.fetch = async (url) => {
        if (String(url).includes("routes.googleapis.com")) {
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 412000,
                  duration: "24000s",
                  polyline: { encodedPolyline: encodePolyline(fiveDayStops.map((s) => [s.lat, s.lng])) },
                  legs: Array.from({ length: 4 }, () => ({ distanceMeters: 103000, duration: "6000s" }))
                }
              ]
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected fetch during route warm: ${url}`);
      };

      const routeRes = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", {
          stops: [...fiveDayStops, fiveDayStops[0]].map((s) => ({ lat: s.lat, lng: s.lng }))
        }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(routeRes.status, 200);

      globalThis.fetch = async (url) => {
        throw new Error(`create-payment must not call external APIs during sandbox multiday checkout: ${url}`);
      };

      const rateMatrix = [
        { tier: "compact", pax: 2, days: 5, expectedUsd: 300 },
        { tier: "sedan", pax: 3, days: 5, expectedUsd: 400 },
        { tier: "minivan", pax: 6, days: 3, expectedUsd: 345 },
        { tier: "hiace", pax: 8, days: 14, expectedUsd: 1820 }
      ];

      for (const tc of rateMatrix) {
        const body = buildMultidayPayload({
          tourDays: tc.days,
          vehicleTier: tc.tier,
          passengers: tc.pax
        });
        const res = await createPaymentHandler.onRequestPost({
          request: makeMapsPostRequest("/api/create-payment", body),
          env
        });
        assert.equal(res.status, 200, `Expected 200 for tier=${tc.tier} days=${tc.days}`);
        const json = await res.json();
        assert.equal(json.ok, true);

        const row = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(json.bookingId).first();
        assert.ok(row, "Booking row must be persisted in D1");
        assert.equal(row.trip_mode, "multiday");
        assert.equal(row.tour_days, tc.days);
        assert.equal(row.total_usd, tc.expectedUsd);
        assert.equal(row.charge_usd, tc.expectedUsd);
        assert.equal(row.is_round_trip, 0);
        assert.equal(row.return_date, body.endDate);
        assert.ok(row.waypoint_label.length <= 220, "waypoint_label must be <= 220 chars");
        assert.ok(
          row.waypoint_label.startsWith(`${tc.days}-Day Circuit`),
          "waypoint_label should include circuit prefix"
        );
        assert.ok(row.special_notes.includes(`[Multi-Day Itinerary: ${body.pickupDate} to ${body.endDate} (${tc.days} Days)]`));
        assert.ok(row.special_notes.includes("Day 1 ("));
        assert.ok(row.special_notes.includes(`Day ${tc.days} (`));
        assert.ok(row.special_notes.includes("Child seat needed on Day 1."));

        if (tc.days === 5) {
          assert.equal(row.distance_km, 412, "5-day circuit should record cached routes:v2 distanceKm");
          assert.ok(row.duration_text.includes("5 Days / 4 Nights"));

          // Verify GET /api/booking-status returns the exact multiday contract needed by booking-confirmation.astro
          const statusRes = await bookingStatusHandler.onRequestGet({
            request: makeMapsGetRequest(
              `/api/booking-status?id=${encodeURIComponent(json.bookingId)}&sig=${encodeURIComponent(json.sig)}`
            ),
            env
          });
          assert.equal(statusRes.status, 200);
          const statusJson = await statusRes.json();
          assert.equal(statusJson.ok, true);
          assert.equal(statusJson.booking.tripMode, "multiday");
          assert.equal(statusJson.booking.returnDate, body.endDate);
          assert.equal(statusJson.booking.isRoundTrip, false);
          assert.equal(statusJson.booking.tourDays, 5);
          assert.equal(statusJson.booking.distanceKm, 412);
        }
      }

      // Edge cases: omitted endDate (derived from tourDays), same-base 4-day tour, long waypoint_label <= 220 & special_notes <= 2000
      const omittedEndBody = buildMultidayPayload({ tourDays: 4, omitEndDate: true, omitReturnDate: true });
      const omittedEndRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", omittedEndBody),
        env
      });
      assert.equal(omittedEndRes.status, 200);
      const omittedEndJson = await omittedEndRes.json();
      const omittedEndRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(omittedEndJson.bookingId).first();
      assert.equal(omittedEndRow.return_date, getColomboDateOffset(13));

      const sameBaseBody = buildMultidayPayload({
        tourDays: 4,
        vehicleTier: "compact",
        stops: Array.from({ length: 4 }, () => ({ name: "Colombo City", lat: 6.9271, lng: 79.8612 }))
      });
      const sameBaseRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", sameBaseBody),
        env
      });
      assert.equal(sameBaseRes.status, 200);
      const sameBaseJson = await sameBaseRes.json();
      const sameBaseRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(sameBaseJson.bookingId).first();
      assert.equal(sameBaseRow.distance_km, 0);
      assert.equal(sameBaseRow.total_usd, 240);
      assert.equal(sameBaseRow.waypoint_label, "4-Day Circuit: Colombo City");

      const longStops = Array.from({ length: 14 }, (_, idx) =>
        idx === 0
          ? { name: "Bandaranaike Int'l Airport (CMB) — Katunayake Base Departure", lat: 7.1808, lng: 79.8841 }
          : {
              name: `Long Sri Lanka Heritage Destination Stop Number ${idx + 1} Boutique Hotel & Villa`,
              lat: 6.0 + idx * 0.15,
              lng: 80.0 + idx * 0.05
            }
      );
      const longBody = buildMultidayPayload({
        tourDays: 14,
        vehicleTier: "sedan",
        stops: longStops,
        specialNotes: "N".repeat(4500)
      });
      const longRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", longBody),
        env
      });
      assert.equal(longRes.status, 200);
      const longJson = await longRes.json();
      const longRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(longJson.bookingId).first();
      assert.ok(longRow.waypoint_label.length <= 220, "waypoint_label must be capped <= 220 chars");
      assert.ok(longRow.special_notes.length <= 4000, "special_notes must be capped <= 4000 chars");
      assert.ok(longRow.special_notes.length > 2000, "special_notes cap must allow detailed daily notes > 2000 chars");
    });

    await test("3.3 POST /api/create-payment & dispatch.js preserve transfer non-regression & format multiday dispatch emails", async () => {
      const d1 = createInMemoryD1();
      const sentEmails = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u === "https://api.resend.com/emails") {
          sentEmails.push(JSON.parse(init.body));
          return new Response(JSON.stringify({ id: `email_${sentEmails.length}` }), { status: 200 });
        }
        throw new Error(`Unexpected fetch: ${u}`);
      };

      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        RESEND_API_KEY: "re_test_key",
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const nonCmbRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          vehicleTier: "sedan",
          passengers: 2,
          pickupDate: getColomboDateOffset(12),
          pickupTime: "10:00",
          originKey: "custom",
          originName: "Kandy City",
          pickupLat: 7.2906,
          pickupLng: 80.6337,
          destName: "Galle Fort",
          destLat: 6.0269,
          destLng: 80.2170,
          distanceKm: 200,
          customerName: "Jane Doe",
          customerEmail: "jane@example.com",
          customerPhone: "+94771112223"
        }),
        env
      });
      assert.equal(nonCmbRes.status, 400, "35 km CMB geoblock must reject Kandy -> Galle point-to-point transfer");

      const colomboCityRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          vehicleTier: "sedan",
          passengers: 2,
          pickupDate: getColomboDateOffset(12),
          pickupTime: "10:00",
          originKey: "custom",
          originName: "Colombo City Hotel",
          pickupLat: 6.9271,
          pickupLng: 79.8612,
          destName: "Kandy City",
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 116,
          customerName: "Colombo Guest",
          customerEmail: "colombo@example.com",
          customerPhone: "+94771112224"
        }),
        env
      });
      assert.equal(colomboCityRes.status, 200, "35 km CMB dispatch rule must accept Colombo City (~28.3 km from CMB) -> Kandy transfer");

      const transferRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          vehicleTier: "sedan",
          passengers: 2,
          pickupDate: getColomboDateOffset(12),
          pickupTime: "10:00",
          isRoundTrip: true,
          returnDate: getColomboDateOffset(15),
          returnTime: "14:00",
          originKey: "cmb-airport",
          originName: "Bandaranaike Int'l Airport (CMB)",
          pickupLat: 7.1808,
          pickupLng: 79.8841,
          destName: "Sigiriya",
          destLat: 7.9570,
          destLng: 80.7603,
          distanceKm: 148,
          customerName: "John Transfer",
          customerEmail: "john@example.com",
          customerPhone: "+94771112223"
        }),
        env
      });
      assert.equal(transferRes.status, 200);
      const transferJson = await transferRes.json();
      const transferRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(transferJson.bookingId).first();
      assert.equal(transferRow.total_usd, 156);
      assert.equal(transferRow.is_round_trip, 1);
      assert.equal(transferRow.waypoint_label, "Direct Express Transfer");

      // Verify 2-band long-haul (>200 km) & >4h Hill-Country buffer transfer pricing via mocked Google Routes API
      const prevFetchForTransfer = globalThis.fetch;
      globalThis.fetch = async (url, init) => {
        if (String(url).includes("routes.googleapis.com")) {
          const reqBody = JSON.parse(init?.body || "{}");
          const dLat = reqBody?.destination?.location?.latLng?.latitude;
          if (Math.abs(dLat - 9.3133) < 0.05) {
            return new Response(
              JSON.stringify({ routes: [{ distanceMeters: 307000, duration: "20700s" }] }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(
            JSON.stringify({ routes: [{ distanceMeters: 168000, duration: "17100s" }] }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return prevFetchForTransfer(url, init);
      };
      try {
        const longHaulCompactRes = await createPaymentHandler.onRequestPost({
          request: makeMapsPostRequest("/api/create-payment", {
            tripMode: "transfer",
            vehicleTier: "compact",
            passengers: 2,
            pickupDate: getColomboDateOffset(13),
            pickupTime: "08:00",
            originKey: "cmb-airport",
            originName: "Bandaranaike Int'l Airport (CMB)",
            pickupLat: 7.1808,
            pickupLng: 79.8841,
            destName: "Puthukkudiyiruppu",
            destLat: 9.3133,
            destLng: 80.6928,
            distanceKm: 307,
            chargeUsd: 146,
            customerName: "Diaspora Guest",
            customerEmail: "diaspora@example.com",
            customerPhone: "+14165550199"
          }),
          env: { ...env, GOOGLE_MAPS_SERVER_KEY: "test_key_longhaul" }
        });
        assert.equal(longHaulCompactRes.status, 200, "307 km Puthukkudiyiruppu Compact must price at $146 USD");
        const longHaulCompactJson = await longHaulCompactRes.json();
        const longHaulCompactRow = await d1.prepare("SELECT total_usd FROM bookings WHERE booking_id = ?").bind(longHaulCompactJson.bookingId).first();
        assert.equal(longHaulCompactRow.total_usd, 146);

        const hillRes = await createPaymentHandler.onRequestPost({
          request: makeMapsPostRequest("/api/create-payment", {
            tripMode: "transfer",
            vehicleTier: "sedan",
            passengers: 2,
            pickupDate: getColomboDateOffset(14),
            pickupTime: "09:00",
            originKey: "cmb-airport",
            originName: "Bandaranaike Int'l Airport (CMB)",
            pickupLat: 7.1808,
            pickupLng: 79.8841,
            destName: "Nuwara Eliya",
            destLat: 6.9497,
            destLng: 80.7891,
            distanceKm: 168,
            chargeUsd: 103,
            customerName: "Hill Country Guest",
            customerEmail: "hill@example.com",
            customerPhone: "+447700900123"
          }),
          env: { ...env, GOOGLE_MAPS_SERVER_KEY: "test_key_hill" }
        });
        assert.equal(hillRes.status, 200, "Nuwara Eliya (168 km, 285 mins) must include +$12 hill-country buffer ($103 Sedan)");
        const hillJson = await hillRes.json();
        const hillRow = await d1.prepare("SELECT total_usd FROM bookings WHERE booking_id = ?").bind(hillJson.bookingId).first();
        assert.equal(hillRow.total_usd, 103);
      } finally {
        globalThis.fetch = prevFetchForTransfer;
      }

      const transferAdminEmail = sentEmails.find((e) => e.subject.includes(transferJson.bookingId));
      assert.ok(transferAdminEmail, "Transfer admin email should be dispatched");
      assert.ok(transferAdminEmail.html.includes("Return Pickup:"), "Round-trip transfer email must show Return Pickup:");
      assert.ok(transferAdminEmail.html.includes("Stopover / Addon:"), "Transfer email must keep Stopover / Addon:");
      assert.ok(!transferAdminEmail.html.includes("Tour End Date:"), "Transfer email must not show Tour End Date:");

      const multiBody = buildMultidayPayload({ tourDays: 5, vehicleTier: "minivan", passengers: 4 });
      const multiRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", multiBody),
        env
      });
      assert.equal(multiRes.status, 200);
      const multiJson = await multiRes.json();

      const multiAdminEmail = sentEmails.find((e) => e.subject.includes(multiJson.bookingId));
      const multiCustomerEmail = sentEmails.find(
        (e) => e.to?.includes("anura@example.com") && e.subject.includes(multiJson.invoiceId)
      );
      assert.ok(multiAdminEmail, "Multi-Day admin email should be dispatched");
      assert.ok(multiCustomerEmail, "Multi-Day customer email should be dispatched");
      assert.ok(multiAdminEmail.html.includes("Tour End Date:"), "Multi-Day admin email must render Tour End Date:");
      assert.ok(multiAdminEmail.html.includes("Tour Circuit:"), "Multi-Day admin email must render Tour Circuit:");
      assert.ok(multiAdminEmail.html.includes("white-space:pre-line"), "Multi-Day admin email must style Special Instructions with white-space:pre-line");
      assert.ok(!multiAdminEmail.html.includes("Return Pickup:"), "Multi-Day admin email must not render Return Pickup:");
      assert.ok(!multiAdminEmail.html.includes("Stopover / Addon:"), "Multi-Day admin email must replace Stopover / Addon: with Tour Circuit:");
      assert.ok(multiCustomerEmail.html.includes("Tour End Date:"), "Multi-Day customer email must render Tour End Date:");
      assert.ok(multiCustomerEmail.html.includes(multiBody.endDate), "Multi-Day customer email must display endDate");
    });

    await test("4.1 cloudflarePagesApiBridgePlugin prepends /api/* before Astro trailingSlash dev middleware", async () => {
      const { cloudflarePagesApiBridgePlugin } = await import("./local-pages-api-middleware.mjs");
      const plugin = cloudflarePagesApiBridgePlugin(process.cwd());
      assert.equal(plugin.enforce, "post", "Plugin should use post order so its return hook runs after Astro trailingSlash unshift");

      const trailingSlashTrap = (_req, res) => {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/html");
        res.end("Your site is configured with trailingSlash set to 'always'.");
      };
      const fakeServer = {
        middlewares: {
          stack: [],
          use(fn) {
            this.stack.push({ route: "", handle: fn });
          }
        }
      };
      // Simulate Astro's post-hook unshifting trailingSlash before Vite calls plugin post-hooks
      const astroPostHook = () => {
        fakeServer.middlewares.stack.unshift({ route: "", handle: trailingSlashTrap });
      };
      const pluginPostHook = plugin.configureServer(fakeServer);
      astroPostHook();
      pluginPostHook();
      await Promise.resolve();
      assert.notEqual(
        fakeServer.middlewares.stack[0].handle,
        trailingSlashTrap,
        "API bridge middleware must sit at stack[0] ahead of Astro trailingSlash handler"
      );

      async function dispatchThroughStack(headers) {
        const statusHolder = { statusCode: 200, body: "" };
        const mockReq = {
          url: "/api/places-autocomplete?q=K&isPickup=false",
          method: "GET",
          headers
        };
        const mockRes = {
          statusCode: 200,
          headersSent: false,
          _headers: {},
          setHeader(k, v) {
            this._headers[k.toLowerCase()] = v;
          },
          end(buf) {
            this.headersSent = true;
            statusHolder.statusCode = this.statusCode;
            statusHolder.body = buf ? Buffer.from(buf).toString("utf8") : "";
          }
        };
        let idx = 0;
        const step = async () => {
          const entry = fakeServer.middlewares.stack[idx++];
          if (!entry) return;
          await entry.handle(mockReq, mockRes, step);
        };
        await step();
        return statusHolder;
      }

      const lanRes = await dispatchThroughStack({
        host: "192.168.1.4:4321",
        origin: "http://192.168.1.4:4321",
        referer: "http://192.168.1.4:4321/getting-around/"
      });
      assert.equal(lanRes.statusCode, 200, "Dev middleware must handle /api/places-autocomplete without 404 or LAN 403");
      assert.deepEqual(JSON.parse(lanRes.body).suggestions, []);

      const evilRes = await dispatchThroughStack({
        host: "192.168.1.4:4321",
        origin: "https://evil.example",
        referer: "https://evil.example/"
      });
      assert.equal(evilRes.statusCode, 403, "Cross-site origin must still receive 403 Forbidden");
    });

    await test("4.2 POST /api/route-directions supports 15-stop round-trip circuit (14 days + return to Day 1) within <= 10 intermediates", async () => {
      const capturedBatches = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u.includes("routes.googleapis.com/directions/v2:computeRoutes")) {
          const parsedBody = JSON.parse(init.body);
          capturedBatches.push(parsedBody);
          const legCount = (parsedBody.intermediates?.length || 0) + 1;
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: legCount * 45000,
                  duration: `${legCount * 3600}s`,
                  polyline: {
                    encodedPolyline: encodePolyline([
                      [7.1808, 79.8841],
                      [7.55, 80.35],
                      [7.957, 80.7603]
                    ])
                  },
                  legs: Array.from({ length: legCount }, () => ({ distanceMeters: 45000, duration: "3600s" }))
                }
              ]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${u}`);
      };

      const fourteen = makeStops(14);
      const fifteenRoundTrip = [...fourteen, { lat: fourteen[0].lat, lng: fourteen[0].lng }];
      const res = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: fifteenRoundTrip }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(capturedBatches.length, 2);
      assert.equal(capturedBatches[0].intermediates.length, 10);
      assert.equal(capturedBatches[1].intermediates.length, 2);
      assert.equal(data.collapsedStopCount, 15);
      assert.equal(data.legs.length, 14);
    });

    await test("4.3 POST /api/create-payment enforces 110 km/day Option 1 extended-route pricing, 0% buffer & 409 FARE_UPDATED guard", async () => {
      const d1 = createInMemoryD1();
      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const heavyFiveDayStops = [
        { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
        { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
        { name: "Kandy Tooth Relic", lat: 7.2906, lng: 80.6337 },
        { name: "Ella Nine Arch Bridge", lat: 6.8667, lng: 81.0466 },
        { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
      ];

      globalThis.fetch = async (url) => {
        if (String(url).includes("routes.googleapis.com")) {
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 723000,
                  duration: "43200s",
                  polyline: { encodedPolyline: encodePolyline(heavyFiveDayStops.map((s) => [s.lat, s.lng])) },
                  legs: Array.from({ length: 5 }, () => ({ distanceMeters: 144600, duration: "8640s" }))
                }
              ]
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected fetch during heavy route warm: ${url}`);
      };

      const warmRes = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", {
          stops: [...heavyFiveDayStops, heavyFiveDayStops[0]].map((s) => ({ lat: s.lat, lng: s.lng }))
        }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(warmRes.status, 200);

      globalThis.fetch = async (url) => {
        throw new Error(`create-payment must not hit upstream APIs during Option 1 test: ${url}`);
      };

      const tamperedPayload = {
        ...buildMultidayPayload({ tourDays: 5, vehicleTier: "sedan", passengers: 2, stops: heavyFiveDayStops }),
        roundTripReturnToStart: true,
        chargeUsd: 400
      };
      const tamperedRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", tamperedPayload),
        env
      });
      assert.equal(tamperedRes.status, 409, "Expected 409 FARE_UPDATED when client omits extended-route fee");
      const tamperedJson = await tamperedRes.json();
      assert.equal(tamperedJson.code, "FARE_UPDATED");
      assert.equal(tamperedJson.updatedUsd, 469, "5 days * $80 + round((723 - 550) * 0.40) = $469");
      assert.equal(tamperedJson.updatedDistanceKm, 723);

      const validExtendedPayload = {
        ...buildMultidayPayload({ tourDays: 5, vehicleTier: "compact", passengers: 2, stops: heavyFiveDayStops }),
        roundTripReturnToStart: true,
        chargeUsd: 361
      };
      const validRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", validExtendedPayload),
        env
      });
      assert.equal(validRes.status, 200);
      const validJson = await validRes.json();
      const row = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(validJson.bookingId).first();
      assert.equal(row.total_usd, 361, "5 days * $60 + round((723 - 550) * 0.35) = $361");
      assert.equal(row.distance_km, 723);
      assert.ok(row.special_notes.includes("Verified Route: ~723 km across 5 consecutive days"));
      assert.ok(row.special_notes.includes("Exact 723 km pickup-to-dropoff odometer limit"));
      assert.ok(row.special_notes.includes("excess beyond 723 km billed at $0.35/km"));
      assert.ok(!row.special_notes.includes("free local/odometer buffer"), "0% free buffer must not promise free buffer km");
      assert.ok(row.special_notes.includes("Standard duty up to 12h/day"));
      assert.ok(row.special_notes.includes("Unbooked drop-offs >160 km from Katunayake"));
      assert.ok(row.special_notes.includes("at least 24h before departure"));
      assert.ok(row.special_notes.includes("vehicle parking charges"));

      // Cold cache miss with GOOGLE_MAPS_SERVER_KEY configured must fetch live Google Routes v2 and populate cache
      const coldFiveDayStops = [
        { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
        { name: "Anuradhapura Sacred City", lat: 8.3114, lng: 80.4037 },
        { name: "Trincomalee Harbour", lat: 8.5874, lng: 81.2152 },
        { name: "Arugam Bay Beach", lat: 6.8404, lng: 81.8368 },
        { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
      ];
      let coldRouteFetches = 0;
      globalThis.fetch = async (url) => {
        if (String(url).includes("routes.googleapis.com")) {
          coldRouteFetches += 1;
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 750000,
                  duration: "45000s",
                  polyline: { encodedPolyline: encodePolyline(coldFiveDayStops.map((s) => [s.lat, s.lng])) },
                  legs: Array.from({ length: 4 }, () => ({ distanceMeters: 187500, duration: "11250s" }))
                }
              ]
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected fetch during cold cache-miss test: ${url}`);
      };
      const coldEnv = { ...env, GOOGLE_MAPS_SERVER_KEY: "test-key" };
      const coldRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 5, vehicleTier: "sedan", passengers: 2, stops: coldFiveDayStops }),
          roundTripReturnToStart: false,
          chargeUsd: 400
        }),
        env: coldEnv
      });
      assert.equal(coldRouteFetches, 1, "Cold cache miss with API key must call Google Routes v2 once");
      assert.equal(coldRes.status, 409, "Cold cache miss must still enforce 409 FARE_UPDATED");
      const coldJson = await coldRes.json();
      assert.equal(coldJson.updatedDistanceKm, 750);
      assert.equal(coldJson.updatedUsd, 480, "5 * $80 + round((750 - 550) * 0.40) = $480");

      const warmAgainRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 5, vehicleTier: "sedan", passengers: 2, stops: coldFiveDayStops }),
          roundTripReturnToStart: false,
          chargeUsd: 480
        }),
        env: coldEnv
      });
      assert.equal(coldRouteFetches, 1, "Second checkout for same stops must reuse cached canonical route");
      assert.equal(warmAgainRes.status, 200);
    });

    await test("4.4 POST /api/route-directions supports 16-stop circuit (Pickup + 14 Days + Return) within <= 10 intermediates", async () => {
      const capturedBatches = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u.includes("routes.googleapis.com/directions/v2:computeRoutes")) {
          const parsedBody = JSON.parse(init.body);
          capturedBatches.push(parsedBody);
          const legCount = (parsedBody.intermediates?.length || 0) + 1;
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: legCount * 42000,
                  duration: `${legCount * 3200}s`,
                  polyline: {
                    encodedPolyline: encodePolyline([
                      [7.1808, 79.8841],
                      [7.55, 80.35],
                      [7.957, 80.7603]
                    ])
                  },
                  legs: Array.from({ length: legCount }, () => ({ distanceMeters: 42000, duration: "3200s" }))
                }
              ]
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${u}`);
      };

      const fourteen = makeStops(14);
      const sixteenCircuit = [
        ...fourteen,
        { name: "Bentota Coastal", lat: 6.4258, lng: 79.9999 },
        { lat: fourteen[0].lat, lng: fourteen[0].lng }
      ];
      const res = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", { stops: sixteenCircuit }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(capturedBatches.length, 2);
      assert.equal(capturedBatches[0].intermediates.length, 10);
      assert.equal(capturedBatches[1].intermediates.length, 3);
      assert.equal(data.collapsedStopCount, 16);
      assert.equal(data.legs.length, 15);
    });

    await test("4.5 POST /api/create-payment validates multidayPickup + Day 1 Overnight Base on same arrival date", async () => {
      const d1 = createInMemoryD1();
      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const invalidPickupPayload = {
        ...buildMultidayPayload({
          tourDays: 3,
          stops: [
            { name: "Colombo City", lat: 6.9271, lng: 79.8612 },
            { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
            { name: "Kandy Tooth Relic", lat: 7.2906, lng: 80.6337 }
          ]
        }),
        multidayPickup: { name: "Outside Bounds", lat: 13.08, lng: 80.27 }
      };
      const badRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", invalidPickupPayload),
        env
      });
      assert.equal(badRes.status, 400, "Out-of-bounds multidayPickup must return 400");

      const pickupStop = {
        name: "Bandaranaike Int'l Airport (CMB)",
        shortLabel: "CMB Airport",
        lat: 7.1808,
        lng: 79.8841
      };
      const overnightStops = [
        { name: "Colombo City", shortLabel: "Colombo", lat: 6.9271, lng: 79.8612 },
        { name: "Sigiriya Lion Rock", shortLabel: "Sigiriya", lat: 7.9570, lng: 80.7603 },
        { name: "Kandy Tooth Relic", shortLabel: "Kandy", lat: 7.2906, lng: 80.6337 }
      ];

      globalThis.fetch = async (url) => {
        if (String(url).includes("routes.googleapis.com")) {
          return new Response(
            JSON.stringify({
              routes: [
                {
                  distanceMeters: 415000,
                  duration: "28800s",
                  polyline: { encodedPolyline: encodePolyline([pickupStop, ...overnightStops, pickupStop].map((s) => [s.lat, s.lng])) },
                  legs: Array.from({ length: 4 }, () => ({ distanceMeters: 103750, duration: "7200s" }))
                }
              ]
            }),
            { status: 200 }
          );
        }
        throw new Error(`Unexpected fetch during pickup+overnight route warm: ${url}`);
      };

      const routeRes = await routeDirectionsHandler.onRequest({
        request: makeMapsPostRequest("/api/route-directions", {
          stops: [pickupStop, ...overnightStops, pickupStop].map((s) => ({ lat: s.lat, lng: s.lng }))
        }),
        env: { GOOGLE_MAPS_SERVER_KEY: "test-key" }
      });
      assert.equal(routeRes.status, 200);

      globalThis.fetch = async (url) => {
        throw new Error(`create-payment must not hit upstream APIs during pickup+overnight test: ${url}`);
      };

      const validPayload = {
        ...buildMultidayPayload({ tourDays: 3, vehicleTier: "sedan", passengers: 2, stops: overnightStops }),
        roundTripReturnToStart: true,
        multidayPickup: pickupStop,
        chargeUsd: 274
      };
      const validRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", validPayload),
        env
      });
      assert.equal(validRes.status, 200);
      const validJson = await validRes.json();
      const row = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(validJson.bookingId).first();
      assert.equal(row.origin_name, "Bandaranaike Int'l Airport (CMB)");
      assert.equal(
        row.dest_name,
        "Bandaranaike Int'l Airport (CMB)",
        "Round-trip multi-day dest_name must resolve to the return pickup anchor"
      );
      assert.equal(row.dropoff_detail, "Bandaranaike Int'l Airport (CMB) (Return to Day 1 Pickup)");
      assert.equal(row.distance_km, 415);
      assert.equal(row.total_usd, 274, "3 days * $80 + round((415 - 330) * 0.40) = $274");
      assert.equal(
        row.waypoint_label,
        "3-Day Circuit (Round Trip): CMB Airport -> Colombo City -> Sigiriya Lion Rock -> Kandy Tooth Relic -> CMB Airport"
      );
      assert.ok(row.special_notes.includes(`Day 1 Pickup (${validPayload.pickupDate} at ${validPayload.pickupTime}): Bandaranaike Int'l Airport (CMB)`));
      assert.ok(row.special_notes.includes(`Day 1 (${validPayload.pickupDate}): Colombo City`));
      assert.ok(row.special_notes.includes("Back to Day 1 Pickup (Bandaranaike Int'l Airport (CMB)) [Round Trip]"));

      // One-way multi-day (roundTripReturnToStart: false) keeps final day stop as dest_name
      const oneWayPayload = {
        ...buildMultidayPayload({ tourDays: 3, vehicleTier: "sedan", passengers: 2, stops: overnightStops }),
        roundTripReturnToStart: false,
        multidayPickup: pickupStop
      };
      const oneWayRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", oneWayPayload),
        env
      });
      assert.equal(oneWayRes.status, 200);
      const oneWayJson = await oneWayRes.json();
      const oneWayRow = await d1.prepare("SELECT dest_name FROM bookings WHERE booking_id = ?").bind(oneWayJson.bookingId).first();
      assert.equal(oneWayRow.dest_name, "Kandy Tooth Relic", "One-way multi-day dest_name must remain final day stop");
    });

    await test("4.6 GET /api/exchange-rate caches live Frankfurter v2 USD->LKR and falls back safely on upstream failure", async () => {
      const evilReq = new Request(`${ORIGIN}/api/exchange-rate`, {
        method: "GET",
        headers: { Origin: "https://evil.example", Referer: "https://evil.example/" }
      });
      const evilRes = await exchangeRateHandler.onRequest({ request: evilReq, env: {} });
      assert.equal(evilRes.status, 403, "Cross-site request to /api/exchange-rate must be rejected");

      let fxFetchCount = 0;
      globalThis.fetch = async (url) => {
        fxFetchCount++;
        if (String(url).includes("api.frankfurter.dev/v2/rates")) {
          return new Response(JSON.stringify({ date: "2026-11-16", base: "USD", quote: "LKR", rate: 99999 }), {
            status: 200
          });
        }
        throw new Error(`Unexpected FX test fetch: ${url}`);
      };
      const bogusRes = await exchangeRateHandler.onRequest({
        request: makeMapsGetRequest("/api/exchange-rate"),
        env: {}
      });
      assert.equal(bogusRes.status, 200);
      const bogusJson = await bogusRes.json();
      assert.equal(bogusJson.isFallback, true, "Out-of-bounds rate must fall back without caching");
      assert.equal(bogusJson.rate, 332.6);
      assert.equal(bogusRes.headers.get("cache-control"), "no-store");

      globalThis.fetch = async () => new Response("Service Unavailable", { status: 503 });
      const errRes = await exchangeRateHandler.onRequest({
        request: makeMapsGetRequest("/api/exchange-rate"),
        env: {}
      });
      assert.equal(errRes.status, 200);
      const errJson = await errRes.json();
      assert.equal(errJson.isFallback, true);
      assert.equal(errJson.rate, 332.6);

      fxFetchCount = 0;
      globalThis.fetch = async (url) => {
        fxFetchCount++;
        if (String(url).includes("api.frankfurter.dev/v2/rates")) {
          // Real Frankfurter v2 /rates?base=USD&quotes=LKR returns a JSON array
          return new Response(
            JSON.stringify([{ date: "2026-11-16", base: "USD", quote: "LKR", rate: 335.4 }]),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected live FX fetch: ${url}`);
      };
      const liveRes = await exchangeRateHandler.onRequest({
        request: makeMapsGetRequest("/api/exchange-rate"),
        env: {}
      });
      assert.equal(liveRes.status, 200);
      assert.equal(liveRes.headers.get("cache-control"), "public, max-age=3600");
      const liveJson = await liveRes.json();
      assert.equal(liveJson.rate, 335.4);
      assert.equal(liveJson.isFallback, false);
      assert.equal(fxFetchCount, 1);

      globalThis.fetch = async (url) => {
        throw new Error(`Cached /api/exchange-rate must not call upstream again: ${url}`);
      };
      const cachedRes = await exchangeRateHandler.onRequest({
        request: makeMapsGetRequest("/api/exchange-rate"),
        env: {}
      });
      assert.equal(cachedRes.status, 200);
      const cachedJson = await cachedRes.json();
      assert.equal(cachedJson.rate, 335.4);
      assert.equal(cachedJson.cacheStatus, "HIT-MEM");
    });

    await test("4.7 POST /api/create-payment uses cached live USD->LKR rate cleanly without extra upstream calls", async () => {
      const d1 = createInMemoryD1();
      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      globalThis.fetch = async (url) => {
        throw new Error(`Warm checkout must reuse cached USD->LKR rate without calling: ${url}`);
      };

      const body = buildMultidayPayload({ tourDays: 5, vehicleTier: "sedan", passengers: 2 });
      const res = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", body),
        env
      });
      assert.equal(res.status, 200);
      const resJson = await res.json();
      assert.equal(resJson.usdToLkr, 335.4);

      const row = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(resJson.bookingId).first();
      assert.equal(row.total_usd, 400);
      assert.equal(row.total_lkr, Math.round(400 * 335.4), "Must persist integer Math.round(400 * 335.4) = 134160");
      assert.equal(row.charge_lkr, 134160);
    });

    await test("4.8 Multi-Day pickupTime, final-day returnTime, luggageCount & childSeat validate, persist & format HTML emails", async () => {
      const d1 = createInMemoryD1();
      const sentEmails = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u === "https://api.resend.com/emails") {
          sentEmails.push(JSON.parse(init.body));
          return new Response(JSON.stringify({ id: `email_4_8_${sentEmails.length}` }), { status: 200 });
        }
        throw new Error(`Unexpected external fetch in Test 4.8: ${u}`);
      };

      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        RESEND_API_KEY: "re_test_key",
        FORMSUBMIT_ENDPOINT: "disabled",
        DISABLE_LIVE_FX: "1"
      };

      const badTimeRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", passengers: 2 }),
          returnTime: "25:99"
        }),
        env
      });
      assert.equal(badTimeRes.status, 400, "Invalid multi-day returnTime must fail validation");

      const badPickupTimeRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", passengers: 2 }),
          pickupTime: "25:99"
        }),
        env
      });
      assert.equal(badPickupTimeRes.status, 400, "Invalid multi-day pickupTime must fail validation");

      const badLuggageRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", passengers: 2 }),
          luggageCount: 25
        }),
        env
      });
      assert.equal(badLuggageRes.status, 400, "Out-of-range luggageCount must fail validation");

      const badSeatRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", passengers: 2 }),
          childSeat: "S".repeat(81)
        }),
        env
      });
      assert.equal(badSeatRes.status, 400, "Oversized childSeat (> 80 chars) must fail validation");

      // Over-capacity luggage must be rejected with 400 LUGGAGE_EXCEEDS_CAPACITY (4 large suitcases > Sedan maxBags 3)
      const overCapLuggageRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", passengers: 2 }),
          luggageCount: 4
        }),
        env
      });
      assert.equal(overCapLuggageRes.status, 400, "4 large suitcases in Sedan (maxBags=3) must return 400");
      assert.equal((await overCapLuggageRes.json()).code, "LUGGAGE_EXCEEDS_CAPACITY");

      const body = {
        ...buildMultidayPayload({ tourDays: 4, vehicleTier: "minivan", passengers: 2 }),
        multidayPickup: {
          name: "Bandaranaike Int'l Airport (CMB)",
          shortLabel: "CMB Airport",
          lat: 7.1808,
          lng: 79.8841
        },
        pickupTime: "08:30",
        returnTime: "16:30",
        luggageCount: 4,
        childSeat: "1x Infant / Toddler Seat (0-3 yrs)"
      };
      const okRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", body),
        env
      });
      assert.equal(okRes.status, 200, "Valid multi-day logistics booking within vehicle luggage capacity must succeed");
      const okJson = await okRes.json();

      const row = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(okJson.bookingId).first();
      assert.equal(row.is_round_trip, 0, "Multi-day booking must keep is_round_trip = 0");
      assert.equal(row.pickup_time, "08:30");
      assert.equal(row.return_time, "16:30");
      assert.equal(row.passengers_summary, "2 Passengers • 4 Large Suitcases • 1x Infant / Toddler Seat (0-3 yrs)");
      assert.ok(
        row.special_notes.includes(`Day 1 Pickup (${body.pickupDate} at 08:30): Bandaranaike Int'l Airport (CMB)`),
        "special_notes must include Day 1 pickup time on pickupStop line"
      );
      assert.ok(
        row.special_notes.includes(`Final-Day Target Time (${body.endDate}): 16:30`),
        "special_notes must include Final-Day Target Time"
      );
      assert.ok(
        row.special_notes.includes("Luggage & Child Seats: 4 Large Suitcases • Safety Seat: 1x Infant / Toddler Seat (0-3 yrs)"),
        "special_notes must include luggage and child seat details"
      );

      const statusRes = await bookingStatusHandler.onRequestGet({
        request: makeMapsGetRequest(
          `/api/booking-status?id=${encodeURIComponent(okJson.bookingId)}&sig=${encodeURIComponent(okJson.sig)}`
        ),
        env
      });
      assert.equal(statusRes.status, 200);
      const statusJson = await statusRes.json();
      assert.equal(statusJson.booking.returnTime, "16:30");
      assert.equal(statusJson.booking.isRoundTrip, false);
      assert.equal(statusJson.booking.passengersSummary, "2 Passengers • 4 Large Suitcases • 1x Infant / Toddler Seat (0-3 yrs)");

      const adminEmail = sentEmails.find((e) => e.subject.includes(okJson.bookingId));
      const custEmail = sentEmails.find(
        (e) => e.to?.includes("anura@example.com") && e.subject.includes(okJson.invoiceId)
      );
      assert.ok(adminEmail?.html.includes(`${body.endDate} (Target Drop-off: 16:30)`), "Admin email must include final-day target drop-off time");
      assert.ok(custEmail?.html.includes(`${body.endDate} (Target Drop-off: 16:30)`), "Customer email must include final-day target drop-off time");
      assert.ok(adminEmail?.html.includes("4 Large Suitcases"), "Admin email must include luggage summary");

      // Zero luggage + "None" childSeat + omitted multidayPickup covers fallback branch cleanly
      const zeroBagsBody = {
        ...buildMultidayPayload({ tourDays: 3, vehicleTier: "compact", passengers: 2 }),
        pickupTime: "09:15",
        luggageCount: 0,
        childSeat: "None"
      };
      const zeroRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", zeroBagsBody),
        env
      });
      assert.equal(zeroRes.status, 200);
      const zeroJson = await zeroRes.json();
      const zeroRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(zeroJson.bookingId).first();
      assert.equal(zeroRow.passengers_summary, "2 Passengers • 0 Large Suitcases");
      assert.ok(
        zeroRow.special_notes.includes(`Day 1 Pickup Time (${zeroBagsBody.pickupDate}): 09:15`),
        "Omitted multidayPickup must emit Day 1 Pickup Time fallback line"
      );
      assert.ok(!zeroRow.special_notes.includes("Safety Seat:"), "None childSeat must not emit Safety Seat line");
    });

    await test("4.9 MultidayItineraryController leaves Start & End dates unlocked initially and transitions cleanly", async () => {
      const today = getColomboDateOffset(0);
      let latestSnap = null;
      const ctrl = new MultidayItineraryController({
        minDays: 3,
        maxDays: 14,
        todayColombo: today,
        initialStartDate: "",
        initialDaysCount: 0,
        onStateChange: (snap) => {
          latestSnap = snap;
        }
      });

      const s0 = ctrl.getSnapshot();
      assert.equal(s0.startDate, "", "Initial startDate must start empty (unlocked)");
      assert.equal(s0.endDate, "", "Initial endDate must start empty (unlocked)");
      assert.equal(s0.hasStartDate, false);
      assert.equal(s0.hasEndDate, false);
      assert.equal(s0.hasDates, false);
      assert.equal(s0.tourDays, 0, "Initial tourDays must be 0 rather than forced 7 days");
      assert.equal(s0.days.length, 0, "Daily stop rows must stay empty until dates are selected");
      assert.equal(s0.isComplete, false);
      assert.equal(s0.minStartDate, addIsoDays(today, 1), "Earliest start date must be tomorrow (24h lead time)");
      assert.equal(s0.minEndDate, addIsoDays(today, 3), "Earliest end date must be tomorrow + 2 days");
      assert.equal(s0.maxEndDate, "");

      // Selecting today must clamp to tomorrow with a 24h lead-time notice
      ctrl.setDates({ startDate: today });
      assert.equal(latestSnap.startDate, addIsoDays(today, 1), "Today startDate must clamp to tomorrow");
      assert.ok(latestSnap.dateNotice?.includes("24 hours notice"), "Clamping today must emit 24h notice");
      ctrl.reset();

      // Picking Start Date alone updates End Date bounds without inventing a 7-day endDate
      const dStart = addIsoDays(today, 5);
      ctrl.setDates({ startDate: dStart });
      assert.equal(latestSnap.startDate, dStart);
      assert.equal(latestSnap.endDate, "", "Setting Start Date alone must not auto-lock Tour End Date");
      assert.equal(latestSnap.hasDates, false);
      assert.equal(latestSnap.tourDays, 0);
      assert.equal(latestSnap.minEndDate, addIsoDays(dStart, 2));
      assert.equal(latestSnap.maxEndDate, addIsoDays(dStart, 13));

      // Picking valid Tour End Date (4 days) unlocks daily rows
      const dEnd4 = addIsoDays(dStart, 3);
      ctrl.setDates({ endDate: dEnd4 });
      assert.equal(latestSnap.hasDates, true);
      assert.equal(latestSnap.tourDays, 4);
      assert.equal(latestSnap.days.length, 4);
      assert.equal(latestSnap.days[0].date, dStart);
      assert.equal(latestSnap.days[3].date, dEnd4);

      // Moving Start Date by +1 day while End Date stays within 3..14 preserves End Date (respects return flight)
      const dStartNext = addIsoDays(dStart, 1);
      ctrl.setDates({ startDate: dStartNext });
      assert.equal(latestSnap.endDate, dEnd4, "End Date within 3..14 window must stay anchored");
      assert.equal(latestSnap.tourDays, 3);

      // Moving Start Date beyond End Date window clears End Date consciously instead of clamping to 3 days
      const dStartAfter = addIsoDays(dEnd4, 1);
      ctrl.setDates({ startDate: dStartAfter });
      assert.equal(latestSnap.startDate, dStartAfter);
      assert.equal(latestSnap.endDate, "", "Out-of-range Start Date shift must clear End Date");
      assert.equal(latestSnap.tourDays, 0);
      assert.equal(latestSnap.days.length, 0);

      // Reset returns to clean unlocked initial state
      ctrl.reset();
      const sReset = ctrl.getSnapshot();
      assert.equal(sReset.startDate, "");
      assert.equal(sReset.endDate, "");
      assert.equal(sReset.tourDays, 0);

      // Picking End Date first when Start Date is empty sets minStartDate & maxStartDate
      const dEndOnly = addIsoDays(today, 10);
      ctrl.setDates({ endDate: dEndOnly });
      assert.equal(latestSnap.startDate, "");
      assert.equal(latestSnap.endDate, dEndOnly);
      assert.equal(latestSnap.hasDates, false);
      assert.equal(latestSnap.maxStartDate, addIsoDays(dEndOnly, -2));

      // Quick Preset auto-fills today + 2 + preset duration when dates were unset (respecting 24h advance rule)
      ctrl.reset();
      ctrl.applyPreset("5-day-hills-heritage");
      assert.equal(latestSnap.hasDates, true);
      assert.equal(latestSnap.tourDays, 5);
      assert.equal(latestSnap.startDate, addIsoDays(today, 2));
      assert.equal(latestSnap.endDate, addIsoDays(today, 6));
      assert.equal(latestSnap.isComplete, true);

      // Shifting Start Date out-of-range when stops are filled preserves stops & shifts End Date
      const shiftedStart = addIsoDays(today, 60);
      ctrl.setDates({ startDate: shiftedStart });
      assert.equal(latestSnap.startDate, shiftedStart);
      assert.equal(latestSnap.endDate, addIsoDays(today, 64), "Filled itinerary must shift End Date instead of wiping");
      assert.equal(latestSnap.tourDays, 5);
      assert.equal(latestSnap.filledCount, 5);
      assert.equal(latestSnap.isComplete, true);
      assert.ok(latestSnap.dateNotice?.includes("5-day itinerary intact"), "Must emit friendly date shift notice");

      // Clear-then-pick sequence (Chrome date picker Clear or fill()) must still preserve filled stops
      const shiftedStart2 = addIsoDays(today, 90);
      ctrl.setDates({ startDate: "" });
      assert.equal(latestSnap.hasDates, false);
      ctrl.setDates({ startDate: shiftedStart2 });
      assert.equal(latestSnap.startDate, shiftedStart2);
      assert.equal(latestSnap.endDate, addIsoDays(today, 94), "Clear-then-pick must restore duration & shift End Date");
      assert.equal(latestSnap.tourDays, 5);
      assert.equal(latestSnap.filledCount, 5);
      assert.equal(latestSnap.isComplete, true);
      assert.ok(latestSnap.dateNotice?.includes("5-day itinerary intact"), "Clear-then-pick must emit date shift notice");

      // Reset clears preserved stops so subsequent dates start blank
      ctrl.reset();
      ctrl.setDates({ startDate: shiftedStart, endDate: addIsoDays(shiftedStart, 4) });
      assert.equal(latestSnap.filledCount, 0, "Reset must clear preserved stops");

      // Setting a 2-day span clamps to 3 days with an explicit notice
      ctrl.setDates({ endDate: addIsoDays(shiftedStart, 1) });
      assert.equal(latestSnap.tourDays, 3);
      assert.equal(latestSnap.endDate, addIsoDays(shiftedStart, 2));
      assert.ok(latestSnap.dateNotice?.includes("Minimum multi-day hire is 3 days"), "Must emit min-days clamp notice");
      await ctrl.waitForPendingRoute(500);
    });

    await test("4.10 POST /api/cancel-booking enforces 24h transfer, 72h/24-72h multiday tiers & >60d IPG notice", async () => {
      const db = createInMemoryD1();
      const formatColomboParts = (ms) => {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Colombo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).formatToParts(new Date(ms));
        const m = {};
        for (const p of parts) m[p.type] = p.value;
        const hh = m.hour === "24" ? "00" : m.hour;
        return { date: `${m.year}-${m.month}-${m.day}`, time: `${hh}:${m.minute}` };
      };

      const insertConfirmedBooking = async ({
        id,
        tripMode,
        offsetHours,
        chargeUsd,
        chargeLkr,
        createdAtIso = new Date().toISOString()
      }) => {
        const { date, time } = formatColomboParts(Date.now() + offsetHours * 3600000);
        const invoiceId = `INV-${id}`;
        await db
          .prepare(
            `INSERT INTO bookings (
              booking_id, invoice_id, status, payment_plan, trip_mode, tour_days,
              origin_name, dest_name, waypoint_label, vehicle_tier, vehicle_label,
              distance_km, duration_text, total_usd, total_lkr, charge_usd, charge_lkr,
              customer_name, customer_email, customer_phone, pickup_date, pickup_time,
              created_at, updated_at
            ) VALUES (?, ?, 'CONFIRMED', 'full', ?, ?, 'CMB Airport', 'Kandy', 'Direct', 'sedan', 'Comfort Hybrid Sedan', 115, '3 hrs', ?, ?, ?, ?, 'Alex Perera', 'alex@example.com', '+94771234567', ?, ?, ?, ?)`
          )
          .bind(
            id,
            invoiceId,
            tripMode,
            tripMode === "multiday" ? 5 : 1,
            chargeUsd,
            chargeLkr,
            chargeUsd,
            chargeLkr,
            date,
            time,
            createdAtIso,
            createdAtIso
          )
          .run();
        const sig = await signBookingToken(id, invoiceId, TEST_TOKEN_SECRET);
        return { id, invoiceId, sig };
      };

      const sentPayloads = [];
      globalThis.fetch = async (url, init) => {
        if (String(url).includes("api.resend.com/emails")) {
          sentPayloads.push(JSON.parse(String(init?.body || "{}")));
          return new Response(JSON.stringify({ id: `email_${sentPayloads.length}` }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      };

      const env = {
        DB: db,
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        RESEND_API_KEY: "re_test_key",
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      const callCancel = async (id, sig, reason = "") => {
        const req = new Request(`${ORIGIN}/api/cancel-booking`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: ORIGIN,
            Referer: `${ORIGIN}/booking-confirmation/`
          },
          body: JSON.stringify({ id, sig, reason })
        });
        const res = await cancelBookingHandler.onRequestPost({ request: req, env });
        return { status: res.status, json: await res.json() };
      };

      // 1. Transfer >= 24h -> 100% refund
      const tOk = await insertConfirmedBooking({ id: "LWF-CANC-T1", tripMode: "transfer", offsetHours: 30, chargeUsd: 90, chargeLkr: 30000 });
      const resT1 = await callCancel(tOk.id, tOk.sig, "Flight shifted");
      assert.equal(resT1.status, 200);
      assert.equal(resT1.json.refundPercent, 100);
      assert.equal(resT1.json.refundLkr, 30000);
      assert.equal(resT1.json.over60Days, false);
      const resT1Repeat = await callCancel(tOk.id, tOk.sig);
      assert.equal(resT1Repeat.json.alreadyCancelled, true);
      assert.equal(resT1Repeat.json.refundPercent, 100);

      // 2. Transfer < 24h -> 400 blocked
      const tLate = await insertConfirmedBooking({ id: "LWF-CANC-T2", tripMode: "transfer", offsetHours: 12, chargeUsd: 90, chargeLkr: 30000 });
      const resT2 = await callCancel(tLate.id, tLate.sig);
      assert.equal(resT2.status, 400);

      // 3. Multi-Day >= 72h -> 100% refund
      const mOk = await insertConfirmedBooking({ id: "LWF-CANC-M1", tripMode: "multiday", offsetHours: 80, chargeUsd: 300, chargeLkr: 100000 });
      const resM1 = await callCancel(mOk.id, mOk.sig);
      assert.equal(resM1.status, 200);
      assert.equal(resM1.json.refundPercent, 100);
      assert.equal(resM1.json.refundLkr, 100000);

      // 4. Multi-Day 24-72h -> 50% partial refund + email reflects 50% & 5-7 working days
      sentPayloads.length = 0;
      const mHalf = await insertConfirmedBooking({ id: "LWF-CANC-M2", tripMode: "multiday", offsetHours: 48, chargeUsd: 300, chargeLkr: 100000 });
      const resM2 = await callCancel(mHalf.id, mHalf.sig, "Schedule change");
      assert.equal(resM2.status, 200);
      assert.equal(resM2.json.refundPercent, 50);
      assert.equal(resM2.json.refundLkr, 50000);
      assert.equal(resM2.json.refundUsd, 150);
      assert.equal(resM2.json.refundTier, "multiday_24_72h");
      const custMailM2 = sentPayloads.find((e) => Array.isArray(e.to) && e.to.includes("alex@example.com"));
      assert.ok(custMailM2 && custMailM2.html.includes("50% partial refund"), "Customer mail must reflect 50% tier");
      assert.ok(custMailM2 && custMailM2.html.includes("5–7 working days"), "Customer mail must state 5-7 working days");

      // 5. Multi-Day < 24h -> 400 blocked
      const mLate = await insertConfirmedBooking({ id: "LWF-CANC-M3", tripMode: "multiday", offsetHours: 10, chargeUsd: 300, chargeLkr: 100000 });
      const resM3 = await callCancel(mLate.id, mLate.sig);
      assert.equal(resM3.status, 400);

      // 6. Payment > 60 days old -> over60Days flag & audit warning
      sentPayloads.length = 0;
      const oldCreatedIso = new Date(Date.now() - 65 * 86400000).toISOString();
      const oldBooking = await insertConfirmedBooking({
        id: "LWF-CANC-OLD",
        tripMode: "multiday",
        offsetHours: 96,
        chargeUsd: 400,
        chargeLkr: 120000,
        createdAtIso: oldCreatedIso
      });
      const resOld = await callCancel(oldBooking.id, oldBooking.sig);
      assert.equal(resOld.status, 200);
      assert.equal(resOld.json.over60Days, true);
      const adminMailOld = sentPayloads.find((e) => Array.isArray(e.to) && e.to.includes("lankawayfinder@gmail.com"));
      assert.ok(adminMailOld && adminMailOld.html.includes("60-day"), "Admin alert must flag >60 day reversal window");
    });

    await test("6. Dialog Genie intermediate states (QR_CODE_GENERATED) preserve PENDING_PAYMENT & allow live verification/confirmation", async () => {
      const db = createInMemoryD1();
      const genieApiKey = "test_live_genie_api_key_1234567890";
      const nowIso = new Date().toISOString();

      const insertRow = async ({ id, status, txId, chargeUsd = 59, chargeLkr = 19605 }) => {
        const invoiceId = `INV-${id}`;
        await db
          .prepare(
            `INSERT INTO bookings (
              booking_id, invoice_id, status, payment_plan, trip_mode,
              origin_name, dest_name, waypoint_label, tour_days,
              vehicle_tier, vehicle_label, distance_km, duration_text,
              total_usd, total_lkr, charge_usd, charge_lkr,
              customer_name, customer_email, customer_phone,
              pickup_date, pickup_time, flight_or_hotel, flight_number,
              dropoff_detail, passengers_summary, special_notes,
              genie_transaction_id, created_at, updated_at, is_round_trip, return_date, return_time
            ) VALUES (?, ?, ?, 'full', 'transfer', 'CMB', 'Kandy', 'Direct Express Transfer', 1,
              'sedan', 'Comfort Hybrid Sedan', 114, '2 hrs 45 mins', ?, ?, ?, ?,
              'Test Guest', 'guest@example.com', '+94770000000',
              '2026-12-07', '10:00', 'CMB Arrivals', 'UL504',
              'Kandy', '2 Passengers', '', ?, ?, ?, 0, '', '')`
          )
          .bind(id, invoiceId, status, chargeUsd, chargeLkr, chargeUsd, chargeLkr, txId, nowIso, nowIso)
          .run();
        const sig = await signBookingToken(id, invoiceId, TEST_TOKEN_SECRET);
        return { id, invoiceId, sig };
      };

      const signGenieHeaders = (nonce, timestamp) => {
        const signature = crypto
          .createHash("sha256")
          .update(`${nonce}${timestamp}${genieApiKey}`)
          .digest("hex");
        return {
          "Content-Type": "application/json",
          "X-Signature": signature,
          "X-Signature-Nonce": nonce,
          "X-Signature-Timestamp": String(timestamp)
        };
      };

      const sentEmails = [];
      const genieTxResponses = new Map();
      let genieLookupCount = 0;

      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u.includes("api.geniebiz.lk/public/v2/transactions/")) {
          genieLookupCount += 1;
          const txId = decodeURIComponent(u.split("/transactions/")[1] || "");
          const mock = genieTxResponses.get(txId);
          if (!mock) return new Response(JSON.stringify({ error: "not found" }), { status: 404 });
          return new Response(JSON.stringify(mock), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (u.includes("api.resend.com/emails")) {
          sentEmails.push(JSON.parse(String(init?.body || "{}")));
          return new Response(JSON.stringify({ id: `em_${sentEmails.length}` }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      };

      const env = {
        DB: db,
        GENIE_API_KEY: genieApiKey,
        GENIE_CURRENCY: "LKR",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        RESEND_API_KEY: "re_test_key",
        FORMSUBMIT_ENDPOINT: "disabled"
      };

      // Case 1: Signed QR_CODE_GENERATED webhook on PENDING_PAYMENT row keeps status = PENDING_PAYMENT (never corrupts D1)
      const b1 = await insertRow({ id: "LWF-QR-1", status: "PENDING_PAYMENT", txId: "6b0405403394eccd98068401" });
      genieTxResponses.set("6b0405403394eccd98068401", {
        id: "6b0405403394eccd98068401",
        localId: b1.id,
        state: "QR_CODE_GENERATED",
        currency: "LKR",
        amount: 1960500
      });
      const whQrRes = await genieWebhookHandler.onRequestPost({
        request: new Request(`${ORIGIN}/api/genie-webhook`, {
          method: "POST",
          headers: signGenieHeaders("nonce-qr-1", Date.now()),
          body: JSON.stringify({
            transactionId: "6b0405403394eccd98068401",
            localId: b1.id,
            state: "QR_CODE_GENERATED"
          })
        }),
        env
      });
      assert.equal(whQrRes.status, 200);
      const whQrJson = await whQrRes.json();
      assert.equal(whQrJson.status, "PENDING_PAYMENT");
      assert.equal(whQrJson.gatewayState, "QR_CODE_GENERATED");
      assert.equal(whQrJson.emailChannel, "skipped-unpaid");
      const b1AfterQr = await db.prepare("SELECT status FROM bookings WHERE booking_id = ?").bind(b1.id).first();
      assert.equal(b1AfterQr.status, "PENDING_PAYMENT", "Intermediate QR_CODE_GENERATED must keep D1 status PENDING_PAYMENT");
      assert.equal(sentEmails.length, 0, "No confirmation email may be sent for QR_CODE_GENERATED");

      // Case 2: Existing legacy row stuck in QR_CODE_GENERATED -> GET /api/booking-status MUST still query live Genie API & confirm
      const b2 = await insertRow({ id: "LWF-QR-2", status: "QR_CODE_GENERATED", txId: "6b0405403394eccd98068402" });
      genieTxResponses.set("6b0405403394eccd98068402", {
        id: "6b0405403394eccd98068402",
        localId: b2.id,
        state: "CONFIRMED",
        currency: "LKR",
        amount: 1960500
      });
      const lookupsBefore = genieLookupCount;
      const stRes = await bookingStatusHandler.onRequestGet({
        request: new Request(
          `${ORIGIN}/api/booking-status?id=${encodeURIComponent(b2.id)}&sig=${encodeURIComponent(b2.sig)}`
        ),
        env
      });
      assert.equal(stRes.status, 200);
      const stJson = await stRes.json();
      assert.ok(genieLookupCount > lookupsBefore, "booking-status MUST query Dialog Genie live API when status is QR_CODE_GENERATED");
      assert.equal(stJson.booking.status, "CONFIRMED");
      const b2AfterSync = await db.prepare("SELECT status, email_sent_at FROM bookings WHERE booking_id = ?").bind(b2.id).first();
      assert.equal(b2AfterSync.status, "CONFIRMED");
      assert.ok(b2AfterSync.email_sent_at, "Confirmation email must be dispatched when QR_CODE_GENERATED syncs to CONFIRMED");

      // Case 3: Out-of-order delayed signed QR_CODE_GENERATED webhook on already-CONFIRMED row must NOT downgrade status
      // (simulate unreachable optional cross-check so raw webhook state QR_CODE_GENERATED reaches DB update guard)
      genieTxResponses.delete("6b0405403394eccd98068402");
      const whLateRes = await genieWebhookHandler.onRequestPost({
        request: new Request(`${ORIGIN}/api/genie-webhook`, {
          method: "POST",
          headers: signGenieHeaders("nonce-late-2", Date.now()),
          body: JSON.stringify({
            transactionId: "6b0405403394eccd98068402",
            localId: b2.id,
            state: "QR_CODE_GENERATED"
          })
        }),
        env
      });
      assert.equal(whLateRes.status, 200);
      const b2AfterLate = await db.prepare("SELECT status FROM bookings WHERE booking_id = ?").bind(b2.id).first();
      assert.equal(b2AfterLate.status, "CONFIRMED", "Late QR_CODE_GENERATED must never downgrade CONFIRMED");

      // Case 4: Unsigned webhook with strict live Genie API confirmation on legacy QR_CODE_GENERATED row MUST upgrade to CONFIRMED
      const b3 = await insertRow({ id: "LWF-QR-3", status: "QR_CODE_GENERATED", txId: "6b0405403394eccd98068403" });
      genieTxResponses.set("6b0405403394eccd98068403", {
        id: "6b0405403394eccd98068403",
        localId: b3.id,
        state: "CONFIRMED",
        currency: "LKR",
        amount: 1960500
      });
      const whUnsignedRes = await genieWebhookHandler.onRequestPost({
        request: new Request(`${ORIGIN}/api/genie-webhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transactionId: "6b0405403394eccd98068403",
            localId: b3.id,
            state: "CONFIRMED"
          })
        }),
        env
      });
      assert.equal(whUnsignedRes.status, 200);
      const b3AfterConfirm = await db.prepare("SELECT status FROM bookings WHERE booking_id = ?").bind(b3.id).first();
      assert.equal(b3AfterConfirm.status, "CONFIRMED", "Strict live-verified webhook must confirm legacy QR_CODE_GENERATED row");

      // Case 5: Legacy QR_CODE_GENERATED row syncing to DECLINED via booking-status updates D1 to DECLINED
      const b4 = await insertRow({ id: "LWF-QR-4", status: "QR_CODE_GENERATED", txId: "6b0405403394eccd98068404" });
      genieTxResponses.set("6b0405403394eccd98068404", {
        id: "6b0405403394eccd98068404",
        localId: b4.id,
        state: "DECLINED",
        currency: "LKR",
        amount: 1960500
      });
      const stDeclinedRes = await bookingStatusHandler.onRequestGet({
        request: new Request(
          `${ORIGIN}/api/booking-status?id=${encodeURIComponent(b4.id)}&sig=${encodeURIComponent(b4.sig)}`
        ),
        env
      });
      assert.equal(stDeclinedRes.status, 200);
      const stDeclinedJson = await stDeclinedRes.json();
      assert.equal(stDeclinedJson.booking.status, "DECLINED");
    });

    await test("4.11 Multi-day 24h lead time, 160km/180km base-zone, 3-4d remote one-way guard & 0% buffer", async () => {
      const db = createInMemoryD1();
      const env = {
        DB: db,
        GENIE_ENV: "sandbox",
        GENIE_API_KEY: "test-key",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        SITE_ORIGIN: ORIGIN
      };

      const formatColomboParts = (ms) => {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Colombo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).formatToParts(new Date(ms));
        const m = {};
        for (const p of parts) m[p.type] = p.value;
        const hh = m.hour === "24" ? "00" : m.hour;
        return { date: `${m.year}-${m.month}-${m.day}`, time: `${hh}:${m.minute}` };
      };

      globalThis.fetch = async (url) => {
        const u = String(url);
        if (u.includes("geniebiz.lk")) {
          return new Response(
            JSON.stringify({ id: "TX-GUARD-1", url: "https://sandbox.geniebiz.lk/pay/guard-1" }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch during Test 4.11: ${u}`);
      };

      // 1) Multi-day pickup < 24h ahead -> 400 SHORT_NOTICE_MULTIDAY
      const soonParts = formatColomboParts(Date.now() + 2 * 3600000);
      const soonMultidayPayload = {
        ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan" }),
        pickupDate: soonParts.date,
        pickupTime: soonParts.time,
        returnDate: getColomboDateOffset(5)
      };
      const soonMdRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", soonMultidayPayload),
        env
      });
      assert.equal(soonMdRes.status, 400, "Multi-day pickup < 24h ahead must return 400");
      const soonMdJson = await soonMdRes.json();
      assert.equal(soonMdJson.code, "SHORT_NOTICE_MULTIDAY");

      // 2) Point-to-point Transfer pickup 2.5h ahead near CMB MUST succeed (near transfer min = 2h)
      const nearTransferParts = formatColomboParts(Date.now() + 2.5 * 3600000);
      const soonTransferRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          origin: "Bandaranaike Int'l Airport (CMB)",
          destination: "Kandy City Centre",
          originLat: 7.1808,
          originLng: 79.8841,
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 114,
          durationText: "2 hrs 45 mins",
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          paymentPlan: "full",
          customerName: "Test Traveler",
          customerEmail: "traveler@example.com",
          customerPhone: "+94771234567",
          pickupDate: nearTransferParts.date,
          pickupTime: nearTransferParts.time,
          flightNumber: "UL504"
        }),
        env
      });
      assert.equal(soonTransferRes.status, 200, "Near-CMB Transfer pickup 2.5h ahead must remain allowed");

      // 3) Multi-day one-way ending in Ella (208 km road / 133 km straight-line) -> 400 OUTSIDE_MULTIDAY_BASE_ZONE
      const ellaOneWayRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 4,
            vehicleTier: "sedan",
            stops: [
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
              { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Ella", lat: 6.8667, lng: 81.0466 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(ellaOneWayRes.status, 400, "One-way ending in Ella (208 km road) must return 400");
      assert.equal((await ellaOneWayRes.json()).code, "OUTSIDE_MULTIDAY_BASE_ZONE");

      // 4) Multi-day one-way ending in Mirissa (178 km road) -> 400 OUTSIDE_MULTIDAY_BASE_ZONE
      const mirissaOneWayRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 4,
            vehicleTier: "sedan",
            stops: [
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Ella", lat: 6.8667, lng: 81.0466 },
              { name: "Mirissa Beach", lat: 5.9483, lng: 80.4716 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(mirissaOneWayRes.status, 400, "One-way ending in Mirissa (178 km road) must return 400");
      assert.equal((await mirissaOneWayRes.json()).code, "OUTSIDE_MULTIDAY_BASE_ZONE");

      // 5) Multi-day double-remote Sigiriya -> Galle (148 + 152 = 300 > 180) & Galle -> Galle (304 > 180) -> 400
      const sigiriyaGalleRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 4,
            vehicleTier: "sedan",
            stops: [
              { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Ella", lat: 6.8667, lng: 81.0466 },
              { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(sigiriyaGalleRes.status, 400, "Double-remote Sigiriya -> Galle (300 km combined) must return 400");
      assert.equal((await sigiriyaGalleRes.json()).code, "OUTSIDE_MULTIDAY_BASE_ZONE");

      const galleLoopRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 3,
            vehicleTier: "sedan",
            stops: [
              { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 },
              { name: "Bentota", lat: 6.4213, lng: 79.9951 },
              { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
            ]
          }),
          roundTripReturnToStart: true
        }),
        env
      });
      assert.equal(galleLoopRes.status, 400, "Double-remote Galle -> Galle (304 km combined) must return 400");
      assert.equal((await galleLoopRes.json()).code, "OUTSIDE_MULTIDAY_BASE_ZONE");

      // 6) Short 3-4 day one-ways at 121-160 km (Galle 152 km, Sigiriya 148 km) MUST return 400 REMOTE_SHORT_ONEWAY_MULTIDAY
      const shortCmbGalleRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 4,
            vehicleTier: "sedan",
            stops: [
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Bentota", lat: 6.4213, lng: 79.9951 },
              { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(shortCmbGalleRes.status, 400, "4-day CMB -> Galle one-way (152 km) must return 400");
      assert.equal((await shortCmbGalleRes.json()).code, "REMOTE_SHORT_ONEWAY_MULTIDAY");

      const shortSigiriyaCmbRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 3,
            vehicleTier: "sedan",
            stops: [
              { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(shortSigiriyaCmbRes.status, 400, "3-day Sigiriya -> CMB one-way (148 km) must return 400");
      assert.equal((await shortSigiriyaCmbRes.json()).code, "REMOTE_SHORT_ONEWAY_MULTIDAY");

      // 7) 5-day CMB -> Galle (152 km), 5-day Sigiriya -> CMB (148 km), and 3-day CMB -> Kandy (114 km <= 120) MUST succeed
      const fiveDayCmbGalleRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 5,
            vehicleTier: "sedan",
            stops: [
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
              { name: "Sigiriya", lat: 7.9570, lng: 80.7603 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Bentota", lat: 6.4213, lng: 79.9951 },
              { name: "Galle Dutch Fort", lat: 6.0269, lng: 80.2170 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(fiveDayCmbGalleRes.status, 200, "5-day CMB -> Galle one-way (152 km) must succeed");

      const fiveDaySigiriyaCmbRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 5,
            vehicleTier: "sedan",
            stops: [
              { name: "Sigiriya Lion Rock", lat: 7.9570, lng: 80.7603 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 },
              { name: "Nuwara Eliya", lat: 6.9497, lng: 80.7891 },
              { name: "Colombo", lat: 6.9271, lng: 79.8612 },
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(fiveDaySigiriyaCmbRes.status, 200, "5-day Sigiriya -> CMB one-way (148 km) must succeed");

      const threeDayCmbKandyRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 3,
            vehicleTier: "sedan",
            stops: [
              { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
              { name: "Pinnawala", lat: 7.3005, lng: 80.3872 },
              { name: "Kandy", lat: 7.2906, lng: 80.6337 }
            ]
          }),
          roundTripReturnToStart: false
        }),
        env
      });
      assert.equal(threeDayCmbKandyRes.status, 200, "3-day CMB -> Kandy one-way (114 km <= 120 km) must succeed");

      // 8) 10-day CMB round-trip through remote stops succeeds with 0% free buffer, 12h duty & remote-drop clauses
      const tenDayStops = [
        { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
        { name: "Sigiriya", lat: 7.9570, lng: 80.7603 },
        { name: "Trincomalee", lat: 8.5874, lng: 81.2152 },
        { name: "Kandy", lat: 7.2906, lng: 80.6337 },
        { name: "Nuwara Eliya", lat: 6.9497, lng: 80.7891 },
        { name: "Ella", lat: 6.8667, lng: 81.0466 },
        { name: "Yala National Park", lat: 6.2792, lng: 81.2877 },
        { name: "Mirissa", lat: 5.9483, lng: 80.4716 },
        { name: "Galle", lat: 6.0269, lng: 80.2170 },
        { name: "Colombo", lat: 6.9271, lng: 79.8612 }
      ];
      const tenDayRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 10, vehicleTier: "minivan", stops: tenDayStops }),
          roundTripReturnToStart: true
        }),
        env
      });
      assert.equal(tenDayRes.status, 200, "10-day CMB round-trip via remote middle stops must succeed");
      const tenDayJson = await tenDayRes.json();
      const tenDayRow = await db.prepare("SELECT special_notes FROM bookings WHERE booking_id = ?").bind(tenDayJson.bookingId).first();
      assert.ok(
        !tenDayRow.special_notes.includes("free local/odometer buffer"),
        "0% buffer voucher must never promise free buffer km"
      );
      assert.ok(tenDayRow.special_notes.includes("pickup-to-dropoff odometer limit"));
      assert.ok(tenDayRow.special_notes.includes("Standard duty up to 12h/day"));
      assert.ok(tenDayRow.special_notes.includes("Unbooked drop-offs >160 km from Katunayake"));
      assert.ok(tenDayRow.special_notes.includes("$0.50/km"), "Minivan voucher must state $0.50/km extra rate");
    });

    await test("4.12 Anti-exploit suite: transfer 2h/4h notice, luggage cap, 12-month horizon, required stops, haversine floor & >250 km/day cap", async () => {
      const db = createInMemoryD1();
      const env = {
        DB: db,
        GENIE_ENV: "sandbox",
        GENIE_API_KEY: "test-key",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        SITE_ORIGIN: ORIGIN
      };

      const formatColomboParts = (ms) => {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Colombo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).formatToParts(new Date(ms));
        const m = {};
        for (const p of parts) m[p.type] = p.value;
        const hh = m.hour === "24" ? "00" : m.hour;
        return { date: `${m.year}-${m.month}-${m.day}`, time: `${hh}:${m.minute}` };
      };

      globalThis.fetch = async (url) => {
        const u = String(url);
        if (u.includes("geniebiz.lk")) {
          return new Response(
            JSON.stringify({ id: "TX-EXPLOIT-1", url: "https://sandbox.geniebiz.lk/pay/exploit-1" }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch during Test 4.12: ${u}`);
      };

      // 1) Transfer < 2h near CMB -> 400 SHORT_NOTICE_TRANSFER (requiredLeadHours: 2)
      const oneHourParts = formatColomboParts(Date.now() + 1 * 3600000);
      const nearTooSoonRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "cmb-airport",
          originName: "Bandaranaike Int'l Airport (CMB)",
          destName: "Kandy City Centre",
          pickupLat: 7.1808,
          pickupLng: 79.8841,
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          customerName: "Short Notice Near",
          customerEmail: "near@example.com",
          customerPhone: "+94771234567",
          pickupDate: oneHourParts.date,
          pickupTime: oneHourParts.time
        }),
        env
      });
      assert.equal(nearTooSoonRes.status, 400, "Near-CMB transfer 1h ahead must return 400");
      const nearTooSoonJson = await nearTooSoonRes.json();
      assert.equal(nearTooSoonJson.code, "SHORT_NOTICE_TRANSFER");
      assert.equal(nearTooSoonJson.requiredLeadHours, 2);

      // 2) Transfer picking up OUTSIDE 35 km (Kandy -> CMB): 2.5h ahead -> 400 (needs 4h); 5h ahead -> 200
      const twoHalfHours = formatColomboParts(Date.now() + 2.5 * 3600000);
      const remoteTooSoonRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "",
          originName: "Kandy City Centre",
          destKey: "cmb-airport",
          destName: "Bandaranaike Int'l Airport (CMB)",
          pickupLat: 7.2906,
          pickupLng: 80.6337,
          destLat: 7.1808,
          destLng: 79.8841,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          customerName: "Short Notice Remote",
          customerEmail: "remote@example.com",
          customerPhone: "+94771234567",
          pickupDate: twoHalfHours.date,
          pickupTime: twoHalfHours.time
        }),
        env
      });
      assert.equal(remoteTooSoonRes.status, 400, "Kandy -> CMB transfer 2.5h ahead must return 400 (requires 4h)");
      const remoteTooSoonJson = await remoteTooSoonRes.json();
      assert.equal(remoteTooSoonJson.code, "SHORT_NOTICE_TRANSFER");
      assert.equal(remoteTooSoonJson.requiredLeadHours, 4);

      const fiveHours = formatColomboParts(Date.now() + 5 * 3600000);
      const remoteOkRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "",
          originName: "Kandy City Centre",
          destKey: "cmb-airport",
          destName: "Bandaranaike Int'l Airport (CMB)",
          pickupLat: 7.2906,
          pickupLng: 80.6337,
          destLat: 7.1808,
          destLng: 79.8841,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          customerName: "Ok Notice Remote",
          customerEmail: "remoteok@example.com",
          customerPhone: "+94771234567",
          pickupDate: fiveHours.date,
          pickupTime: fiveHours.time
        }),
        env
      });
      assert.equal(remoteOkRes.status, 200, "Kandy -> CMB transfer 5h ahead must succeed");

      // 3) Luggage capacity enforcement across Compact (max 2), Sedan (max 3), Transfer bags
      const compact3BagsRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "compact", passengers: 2 }),
          luggageCount: 3
        }),
        env
      });
      assert.equal(compact3BagsRes.status, 400, "3 suitcases in Compact (maxBags=2) must fail");
      assert.equal((await compact3BagsRes.json()).code, "LUGGAGE_EXCEEDS_CAPACITY");

      const transferOverBagsRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "cmb-airport",
          originName: "Bandaranaike Int'l Airport (CMB)",
          destName: "Kandy City Centre",
          pickupLat: 7.1808,
          pickupLng: 79.8841,
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 4,
          customerName: "Heavy Bags",
          customerEmail: "bags@example.com",
          customerPhone: "+94771234567",
          pickupDate: fiveHours.date,
          pickupTime: fiveHours.time
        }),
        env
      });
      assert.equal(transferOverBagsRes.status, 400, "4 suitcases in Sedan transfer must fail");
      assert.equal((await transferOverBagsRes.json()).code, "LUGGAGE_EXCEEDS_CAPACITY");

      // 4) 12-month (365d) max booking horizon enforced on both Multiday & Transfer
      const tooFarDate = getColomboDateOffset(370);
      const mdTooFarRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, startOffset: 370, vehicleTier: "sedan" }),
          pickupDate: tooFarDate
        }),
        env
      });
      assert.equal(mdTooFarRes.status, 400, "Multi-day booking 370 days ahead must return 400");
      assert.equal((await mdTooFarRes.json()).code, "BOOKING_TOO_FAR_AHEAD");

      const tfTooFarRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "cmb-airport",
          originName: "Bandaranaike Int'l Airport (CMB)",
          destName: "Kandy",
          pickupLat: 7.1808,
          pickupLng: 79.8841,
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          customerName: "Far Future",
          customerEmail: "future@example.com",
          customerPhone: "+94771234567",
          pickupDate: tooFarDate,
          pickupTime: "10:00"
        }),
        env
      });
      assert.equal(tfTooFarRes.status, 400, "Transfer booking 370 days ahead must return 400");
      assert.equal((await tfTooFarRes.json()).code, "BOOKING_TOO_FAR_AHEAD");

      const tfReturnTooFarRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          tripMode: "transfer",
          originKey: "cmb-airport",
          originName: "Bandaranaike Int'l Airport (CMB)",
          destName: "Kandy",
          pickupLat: 7.1808,
          pickupLng: 79.8841,
          destLat: 7.2906,
          destLng: 80.6337,
          distanceKm: 114,
          vehicleTier: "sedan",
          passengers: 2,
          bags: 2,
          isRoundTrip: true,
          returnDate: getColomboDateOffset(500),
          returnTime: "12:00",
          customerName: "Far Return",
          customerEmail: "farreturn@example.com",
          customerPhone: "+94771234567",
          pickupDate: fiveHours.date,
          pickupTime: fiveHours.time
        }),
        env
      });
      assert.equal(tfReturnTooFarRes.status, 400, "Round-trip transfer returnDate 500 days ahead must return 400");
      assert.equal((await tfReturnTooFarRes.json()).code, "BOOKING_TOO_FAR_AHEAD");

      // 5) Missing multidayStops MUST be rejected with 400 (cannot bypass base-zone or distance check)
      const missingStopsPayload = buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan" });
      delete missingStopsPayload.multidayStops;
      const missingStopsRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", missingStopsPayload),
        env
      });
      assert.equal(missingStopsRes.status, 400, "Omitting multidayStops on multiday checkout must return 400");

      // 6) Haversine distance floor (x1.25) when Google Maps key is unset & client passes distanceKm: 0
      const offlineLongStops = [
        { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
        { name: "Trincomalee", lat: 8.5874, lng: 81.2152 },
        { name: "Ella", lat: 6.8667, lng: 81.0466 },
        { name: "Galle", lat: 6.0269, lng: 80.2170 }
      ];
      const floorRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 4, vehicleTier: "sedan", stops: offlineLongStops }),
          roundTripReturnToStart: true,
          distanceKm: 0,
          chargeUsd: 320
        }),
        env
      });
      assert.equal(floorRes.status, 409, "Offline haversine floor must catch tampered $320 fare on long 4-day loop");
      const floorJson = await floorRes.json();
      assert.equal(floorJson.code, "FARE_UPDATED");
      assert.ok(floorJson.updatedDistanceKm > 600, `Expected haversine floor > 600 km, got ${floorJson.updatedDistanceKm}`);
      assert.ok(floorJson.updatedUsd > 380, `Expected updated fare > $380, got $${floorJson.updatedUsd}`);

      // 7) Marathon route > 250 km/day average MUST be rejected with 400 MARATHON_ROUTE_MULTIDAY
      const marathonStops = [
        { name: "Bandaranaike Int'l Airport (CMB)", lat: 7.1808, lng: 79.8841 },
        { name: "Jaffna", lat: 9.6615, lng: 80.0255 },
        { name: "Trincomalee", lat: 8.5874, lng: 81.2152 }
      ];
      const marathonRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({ tourDays: 3, vehicleTier: "sedan", stops: marathonStops }),
          roundTripReturnToStart: true
        }),
        env
      });
      assert.equal(marathonRes.status, 400, "3-day Jaffna+Trincomalee loop (> 250 km/day) must return 400");
      assert.equal((await marathonRes.json()).code, "MARATHON_ROUTE_MULTIDAY");
    });

    await test("4.13 Audit fixes: hotel pickup omits fake flight tracking, round-trip maps include waypoints, Day 1 Pickup uses isPickup=false & pins reverse-geocode", async () => {
      const d1 = createInMemoryD1();
      const sentEmails = [];
      globalThis.fetch = async (url, init) => {
        const u = String(url);
        if (u === "https://api.resend.com/emails") {
          sentEmails.push(JSON.parse(init.body));
          return new Response(JSON.stringify({ id: `email_4_13_${sentEmails.length}` }), { status: 200 });
        }
        throw new Error(`Unexpected fetch in Test 4.13: ${u}`);
      };

      const env = {
        DB: d1,
        GENIE_ENV: "sandbox",
        BOOKING_TOKEN_SECRET: TEST_TOKEN_SECRET,
        RESEND_API_KEY: "re_test_key",
        FORMSUBMIT_ENDPOINT: "disabled",
        DISABLE_LIVE_FX: "1"
      };

      // 1) Hotel pickup multi-day round-trip with no flight number:
      //    - dest_name resolves back to hotel pickup
      //    - flight_number defaults to "Hotel Pickup (No Flight)" (not "Multi-Day Tour")
      //    - emails omit "Track Flight Live", "Airport Meet & Greet Flight Tracking", and "BIA Arrival Lounge"
      //    - Admin Google Maps URL carries &waypoints= for the intermediate stops
      const hotelPickup = {
        name: "Heritance Negombo",
        shortLabel: "Heritance Negombo",
        lat: 7.2329,
        lng: 79.8407
      };
      const hotelRes = await createPaymentHandler.onRequestPost({
        request: makeMapsPostRequest("/api/create-payment", {
          ...buildMultidayPayload({
            tourDays: 3,
            vehicleTier: "sedan",
            passengers: 2,
            stops: [
              { name: "Sigiriya Lion Rock", lat: 7.957, lng: 80.7603 },
              { name: "Kandy Tooth Relic", lat: 7.2906, lng: 80.6337 },
              { name: "Kandy Tooth Relic", lat: 7.2906, lng: 80.6337 }
            ]
          }),
          multidayPickup: hotelPickup,
          roundTripReturnToStart: true
        }),
        env
      });
      assert.equal(hotelRes.status, 200);
      const hotelJson = await hotelRes.json();
      const hotelRow = await d1.prepare("SELECT * FROM bookings WHERE booking_id = ?").bind(hotelJson.bookingId).first();
      assert.equal(hotelRow.dest_name, "Heritance Negombo");
      assert.equal(hotelRow.flight_number, "Hotel Pickup (No Flight)");

      const adminMail = sentEmails.find((e) => e.subject.includes(hotelJson.bookingId));
      const custMail = sentEmails.find(
        (e) => e.to?.includes("anura@example.com") && e.subject.includes(hotelJson.invoiceId)
      );
      assert.ok(adminMail, "Admin email must be sent");
      assert.ok(custMail, "Customer email must be sent");
      assert.ok(!adminMail.subject.includes("Multi-Day Tour"), "Admin subject must not include fake Multi-Day Tour flight");
      assert.ok(!adminMail.html.includes("Track Flight Live"), "Hotel pickup admin email must not show Track Flight Live");
      assert.ok(!adminMail.html.includes("Airport Meet &amp; Greet Flight Tracking"), "Hotel pickup must hide airport flight banner");
      assert.ok(adminMail.html.includes("&waypoints="), "Round-trip multi-day Google Maps link must include waypoints");
      assert.ok(!custMail.subject.includes("Flight"), "Hotel pickup customer subject must omit fake Flight label");
      assert.ok(!custMail.html.includes("BIA Arrival Lounge"), "Hotel pickup customer email must hide BIA Arrival Lounge box");
      assert.ok(!custMail.html.includes("✈️ Flight Number"), "Hotel pickup customer email must hide Flight Number row");

      // 2) MultidayItineraryController Day 1 Pickup autocomplete uses isPickup=false (island-wide up to 160 km)
      const fetchedUrls = [];
      let latestSnap = null;
      const ctrl = new MultidayItineraryController({
        minDays: 3,
        maxDays: 14,
        todayColombo: getColomboDateOffset(0),
        initialStartDate: getColomboDateOffset(3),
        initialDaysCount: 3,
        onStateChange: (s) => {
          latestSnap = s;
        },
        fetcher: async (url, init) => {
          const u = String(url);
          fetchedUrls.push({ url: u, method: init?.method || "GET" });
          if (u.startsWith("/api/places-autocomplete")) {
            return new Response(
              JSON.stringify({
                suggestions: [
                  {
                    placeId: "ChIJKandyTest",
                    mainText: "Kandy City Centre",
                    secondaryText: "Kandy, Sri Lanka",
                    fullText: "Kandy City Centre, Kandy, Sri Lanka"
                  }
                ]
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (u === "/api/places-nearby") {
            return new Response(
              JSON.stringify({
                placeId: "ChIJAhangamaTest",
                name: "Ahangama Beach Villa",
                address: "Ahangama, Southern Province, Sri Lanka",
                lat: 5.9714,
                lng: 80.3642
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      });

      ctrl.updatePickupQueryText("Kandy");
      await new Promise((resolve) => {
        ctrl.searchPlacesForSlot(PICKUP_SLOT_INDEX, "Kandy", (res) => {
          if (!res.loading && res.predictions.length > 0) resolve();
        });
      });
      const autoCall = fetchedUrls.find((c) => c.url.startsWith("/api/places-autocomplete"));
      assert.ok(autoCall, "Must call /api/places-autocomplete");
      assert.ok(autoCall.url.includes("isPickup=false"), "Multi-Day Day 1 Pickup must use isPickup=false for 160 km reach");

      // 3) Dropping a custom map pin >2 km from preset hubs reverse-geocodes asynchronously via /api/places-nearby
      ctrl.setSlotFromMapCoords(0, 5.9714, 80.3642);
      assert.ok(latestSnap.days[0].name.startsWith("Map Pin ("), "Immediate pin label starts with coordinate fallback");
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(latestSnap.days[0].name, "Ahangama Beach Villa", "Custom map pin must reverse-geocode to place name");
      assert.equal(latestSnap.days[0].lat, 5.9714, "Exact pinned latitude must be preserved");
      assert.equal(latestSnap.days[0].lng, 80.3642, "Exact pinned longitude must be preserved");
      ctrl.destroy();
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log(`\n================================================================`);
  console.log(`    RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log(`================================================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runSuite().catch((err) => {
  console.error("Unhandled suite error:", err);
  process.exit(1);
});
