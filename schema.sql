-- Cloudflare D1 Database Schema for LankaWayfinder Chauffeur Bookings & Invoices
-- Note: `/functions/api/create-payment.js` also runs `CREATE TABLE IF NOT EXISTS` automatically.

CREATE TABLE IF NOT EXISTS bookings (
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
);

CREATE INDEX IF NOT EXISTS idx_bookings_pickup_date ON bookings(pickup_date);
CREATE INDEX IF NOT EXISTS idx_bookings_customer_email ON bookings(customer_email);
