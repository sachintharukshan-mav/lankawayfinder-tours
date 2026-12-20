export type VehicleTierKey = "compact" | "sedan" | "minivan" | "hiace";

export interface FleetTier {
  key: VehicleTierKey;
  order: number;
  name: string;
  shortName: string;
  cardTitle: string;
  badge: string;
  models: string;
  shortModels: string;
  image: string;
  dailyUsd: number;
  baseTransferUsd: number;
  perKmUsd: number;
  longHaulPerKmUsd: number;
  hillCountryBufferUsd: number;
  extraKmUsd: number;
  maxPax: number;
  maxBags: number;
  passengersLabel: string;
  luggageLabel: string;
  capacityCompact: string;
}

export interface CmbTransferCorridor {
  key: string;
  label: string;
  shortDest: string;
  toName: string;
  toLat: number;
  toLng: number;
  distanceKm: number;
  durationText: string;
  highway: string;
  sedanUsd: number;
  vanUsd: number;
  compactUsd: number;
  hiaceUsd: number;
}

export const BRAND_ENTITY = {
  legalName: "LankaWayfinder Pvt Ltd",
  brandName: "LankaWayfinder.tours",
  shortName: "LankaWayfinder",
  url: "https://lankawayfinder.tours",
  location: "Katunayake / CMB Airport, Sri Lanka",
  whatsappDisplay: "+94 77 405 2202",
  whatsappE164: "+94774052202",
  whatsappUrl: "https://wa.me/94774052202",
  transferBookingPath: "/getting-around/#uber-map-booking",
  transferBookingUrl: "https://lankawayfinder.tours/getting-around/#uber-map-booking",
} as const;

export const CANONICAL_KM_PER_DAY = 110;
export const TRANSFER_LONG_HAUL_BREAK_KM = 200;
export const TRANSFER_HILL_COUNTRY_MIN_MINS = 240;
export const FLEET_RANGE_LABEL = "$60–$130/day";
export const FLEET_RANGE_SUMMARY = "4 Categories • $60–$130/day • Vehicle + Driver Only";
export const CMB_COORDS = {
  name: "Bandaranaike International Airport (CMB)",
  lat: 7.1808,
  lng: 79.8841,
} as const;

export const FLEET_TIERS: readonly FleetTier[] = [
  {
    key: "compact",
    order: 1,
    name: "Economy Compact",
    shortName: "Economy Compact Car",
    cardTitle: "Economy Compact + Private Driver",
    badge: "Category 1 • Budget Compact",
    models: "Suzuki WagonR / Perodua Axia",
    shortModels: "Suzuki WagonR / Axia",
    image: "/assets/vehicles/compact-hatchback.jpg",
    dailyUsd: 60,
    baseTransferUsd: 18,
    perKmUsd: 0.37,
    longHaulPerKmUsd: 0.5,
    hillCountryBufferUsd: 10,
    extraKmUsd: 0.35,
    maxPax: 2,
    maxBags: 2,
    passengersLabel: "1–2 Passengers",
    luggageLabel: "2 Bags",
    capacityCompact: "1–2 Pax • 2 Bags",
  },
  {
    key: "sedan",
    order: 2,
    name: "Comfort Hybrid Sedan",
    shortName: "Comfort Hybrid Sedan",
    cardTitle: "Comfort Hybrid Sedan + Private Chauffeur",
    badge: "Category 2 • Most Popular",
    models: "Toyota Prius / Axio / Honda Grace",
    shortModels: "Toyota Prius / Axio",
    image: "/assets/vehicles/comfort-hybrid-sedan.jpg",
    dailyUsd: 80,
    baseTransferUsd: 20,
    perKmUsd: 0.42,
    longHaulPerKmUsd: 0.56,
    hillCountryBufferUsd: 12,
    extraKmUsd: 0.4,
    maxPax: 3,
    maxBags: 3,
    passengersLabel: "1–3 Passengers",
    luggageLabel: "2–3 Large Suitcases",
    capacityCompact: "1–3 Pax • 2–3 Large Suitcases",
  },
  {
    key: "minivan",
    order: 3,
    name: "Executive Mini-Van",
    shortName: "Executive KDH Mini-Van",
    cardTitle: "Executive Mini-Van + Chauffeur",
    badge: "Category 3 • Family & Group Favorite",
    models: "Toyota KDH Flat-Roof / Noah",
    shortModels: "Toyota KDH Flat-Roof",
    image: "/assets/vehicles/executive-kdh-minivan.jpg",
    dailyUsd: 115,
    baseTransferUsd: 25,
    perKmUsd: 0.46,
    longHaulPerKmUsd: 0.6,
    hillCountryBufferUsd: 15,
    extraKmUsd: 0.5,
    maxPax: 6,
    maxBags: 6,
    passengersLabel: "4–6 Passengers",
    luggageLabel: "6 Suitcases",
    capacityCompact: "4–6 Pax • 6 Suitcases",
  },
  {
    key: "hiace",
    order: 4,
    name: "Grand High-Roof Van",
    shortName: "Grand High-Roof KDH Van",
    cardTitle: "Grand High-Roof Van + Chauffeur",
    badge: "Category 4 • Large Groups (6–9 Pax)",
    models: "Toyota KDH Commuter",
    shortModels: "Toyota KDH Commuter",
    image: "/assets/vehicles/grand-highroof-van.jpg",
    dailyUsd: 130,
    baseTransferUsd: 31,
    perKmUsd: 0.52,
    longHaulPerKmUsd: 0.66,
    hillCountryBufferUsd: 18,
    extraKmUsd: 0.55,
    maxPax: 9,
    maxBags: 10,
    passengersLabel: "6–9 Passengers",
    luggageLabel: "8–10 Large Bags",
    capacityCompact: "6–9 Pax • 8–10 Large Bags",
  },
] as const;

export const FLEET_TIER_BY_KEY: Record<VehicleTierKey, FleetTier> = {
  compact: FLEET_TIERS[0],
  sedan: FLEET_TIERS[1],
  minivan: FLEET_TIERS[2],
  hiace: FLEET_TIERS[3],
};

export function calculateTransferFareUsd(
  tierKey: VehicleTierKey,
  distanceKm: number,
  durationMins = 0
): number {
  const tier = FLEET_TIER_BY_KEY[tierKey];
  const band1Km = Math.min(distanceKm, TRANSFER_LONG_HAUL_BREAK_KM);
  const band2Km = Math.max(0, distanceKm - TRANSFER_LONG_HAUL_BREAK_KM);
  const hillBuffer =
    distanceKm <= TRANSFER_LONG_HAUL_BREAK_KM && durationMins >= TRANSFER_HILL_COUNTRY_MIN_MINS
      ? tier.hillCountryBufferUsd
      : 0;
  return Math.round(
    tier.baseTransferUsd + band1Km * tier.perKmUsd + band2Km * tier.longHaulPerKmUsd + hillBuffer
  );
}

export function calculateMultiDayTotalUsd(tierKey: VehicleTierKey, days: number): number {
  return FLEET_TIER_BY_KEY[tierKey].dailyUsd * days;
}

export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}

function buildCorridor(input: {
  key: string;
  label: string;
  shortDest: string;
  toName: string;
  toLat: number;
  toLng: number;
  distanceKm: number;
  durationText: string;
  highway: string;
}): CmbTransferCorridor {
  return {
    ...input,
    compactUsd: calculateTransferFareUsd("compact", input.distanceKm),
    sedanUsd: calculateTransferFareUsd("sedan", input.distanceKm),
    vanUsd: calculateTransferFareUsd("minivan", input.distanceKm),
    hiaceUsd: calculateTransferFareUsd("hiace", input.distanceKm),
  };
}

export const CMB_TRANSFER_LEDGER: readonly CmbTransferCorridor[] = [
  buildCorridor({
    key: "sigiriya",
    label: "CMB Airport ↔ Sigiriya / Dambulla",
    shortDest: "Sigiriya",
    toName: "Sigiriya, Sri Lanka",
    toLat: 7.957,
    toLng: 80.7603,
    distanceKm: 148,
    durationText: "~3 hrs 15 mins",
    highway: "E04 Central Expressway & A6 Corridor",
  }),
  buildCorridor({
    key: "kandy",
    label: "CMB Airport ↔ Kandy City",
    shortDest: "Kandy",
    toName: "Kandy, Sri Lanka",
    toLat: 7.2906,
    toLng: 80.6337,
    distanceKm: 114,
    durationText: "~2 hrs 45 mins",
    highway: "E04 Central Expressway & Kadugannawa Pass",
  }),
  buildCorridor({
    key: "galle",
    label: "CMB Airport ↔ Galle Fort / Unawatuna",
    shortDest: "Galle",
    toName: "Galle Fort, Sri Lanka",
    toLat: 6.0269,
    toLng: 80.217,
    distanceKm: 152,
    durationText: "~2 hrs 10 mins",
    highway: "E03 Airport + E01 Southern Expressway",
  }),
  buildCorridor({
    key: "mirissa",
    label: "CMB Airport ↔ Mirissa / Weligama",
    shortDest: "Mirissa",
    toName: "Mirissa, Sri Lanka",
    toLat: 5.9483,
    toLng: 80.4716,
    distanceKm: 178,
    durationText: "~2 hrs 30 mins",
    highway: "E03 + E01 Southern Expressway Fast Track",
  }),
  buildCorridor({
    key: "ella",
    label: "CMB Airport ↔ Ella Highlands",
    shortDest: "Ella",
    toName: "Ella, Sri Lanka",
    toLat: 6.8667,
    toLng: 81.0466,
    distanceKm: 208,
    durationText: "~5 hrs 15 mins",
    highway: "E04 Central Exp & Nuwara Eliya / A5 Pass",
  }),
  buildCorridor({
    key: "bentota",
    label: "CMB Airport ↔ Bentota / Ahungalla",
    shortDest: "Bentota",
    toName: "Bentota, Sri Lanka",
    toLat: 6.4213,
    toLng: 79.9951,
    distanceKm: 108,
    durationText: "~1 hr 35 mins",
    highway: "E03 + E01 Welipenna Coastal Exit",
  }),
] as const;
