import {
  CANONICAL_KM_PER_DAY,
  FLEET_TIER_BY_KEY,
  calculateMultiDayTotalUsd,
  formatUsd,
  type VehicleTierKey,
} from "./fleetRates";

function formatTierDaysRate(tierKey: VehicleTierKey, days: number): string {
  const daily = FLEET_TIER_BY_KEY[tierKey].dailyUsd;
  const total = calculateMultiDayTotalUsd(tierKey, days);
  return `${formatUsd(total)} USD ($${daily}/day)`;
}

export interface ItineraryDay {
  day: number;
  title: string;
  driveTime: string;
  distance: string;
  route: string;
  morning: string;
  afternoon: string;
  evening: string;
  highlightExcursion?: {
    title: string;
    url: string;
    badge: string;
  };
}

export interface ItineraryData {
  slug: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
  updatedDate: string;
  shortTitle: string;
  durationDays: number;
  totalKm: string;
  overview: string;
  idealFor: string;
  routeCorridor: string;
  image: string;
  vehicleRates: {
    compact: string;
    sedan: string;
    minivan: string;
    hiace: string;
  };
  highlights: string[];
  days: ItineraryDay[];
  roadAdvice: string[];
  calculatorPreset: {
    itinerary: "3day" | "5day" | "7day" | "10day";
    vehicle: "compact" | "sedan" | "minivan" | "hiace";
  };
  faqs: Array<{ q: string; a: string }>;
}

export const itinerariesData: ItineraryData[] = [
  {
    slug: "7-days-sri-lanka-car-and-driver-itinerary",
    title: "7-Day Sri Lanka Classic Island Loop with Private Driver (2026)",
    seoTitle: "7-Day Sri Lanka Car & Driver Loop (2026): Costs & Map",
    seoDescription: "7-day Sri Lanka private driver loop: Sigiriya, Kandy, Ella, Yala & Galle. Fixed vehicle + driver fares ($420–$910), fuel, tolls & zero hotel bundling.",
    updatedDate: "2026-11-23",
    shortTitle: "7-Day Classic Island Loop",
    durationDays: 7,
    totalKm: "~770 km",
    overview: "The gold-standard Sri Lanka travel route. Connect ancient UNESCO citadels in Sigiriya, royal Buddhist temples in Kandy, misty tea plantations in Nuwara Eliya, the scenic mountain railway to Ella, wild elephant safari in Udawalawe, and colonial ramparts in Galle—all with seamless door-to-door luggage custody.",
    idealFor: "First-time travelers, couples, and families wanting the perfect balance of culture, scenic trains, wildlife, and southern beaches.",
    routeCorridor: "Colombo Airport (CMB) → Sigiriya → Kandy → Nuwara Eliya → Ella → Udawalawe Safari → Mirissa / Galle",
    image: "https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?auto=format&fit=crop&w=1200&q=80",
    vehicleRates: {
      compact: formatTierDaysRate("compact", 7),
      sedan: formatTierDaysRate("sedan", 7),
      minivan: formatTierDaysRate("minivan", 7),
      hiace: formatTierDaysRate("hiace", 7),
    },
    highlights: [
      "Climb Sigiriya Lion Rock at sunrise and Pidurangala for epic panoramic vistas",
      "Observe 100+ wild elephants at Minneriya or Kaudulla National Park",
      "Kandy Temple of the Sacred Tooth Relic & Royal Botanical Gardens",
      "Scenic Highland train ride from Nanu Oya to Ella over Nine Arch Bridge",
      "Transit Elephant Safari in Udawalawe on the way to southern beaches",
      "Sunset stroll along 17th-century UNESCO Dutch Fort walls in Galle"
    ],
    roadAdvice: [
      "Driving in Sri Lanka averages 30–40 km/h due to winding mountain roads, tuk-tuks, and village pedestrian zones; never estimate drive times purely on highway distance.",
      "The 'Luggage Leapfrog': Take the scenic train between Nanu Oya and Ella with just a daypack while your chauffeur safely transports your heavy suitcases by road directly to your Ella hotel.",
      "You book your own hotels with 100% freedom; your driver stays at complimentary hotel driver quarters or independent driver canteens."
    ],
    calculatorPreset: {
      itinerary: "7day",
      vehicle: "sedan"
    },
    days: [
      {
        day: 1,
        title: "Airport Arrival & Central Expressway to Sigiriya",
        driveTime: "3.5 Hours",
        distance: "148 km",
        route: "CMB Bandaranaike Airport → Kurunegala (E04) → Dambulla → Sigiriya",
        morning: "Meet and greet your private chauffeur inside the BIA Arrival Lounge (Bandaranaike International Airport). Receive chilled bottled water and enjoy comfortable air-conditioned expressway cruising.",
        afternoon: "Stop at Dambulla Cave Temples to admire ancient Buddhist cave murals while your driver safeguards all luggage in the vehicle trunk.",
        evening: "Check into your Sigiriya jungle resort or treehouse villa. Relax by the pool with views of the illuminated Lion Rock.",
        highlightExcursion: {
          title: "Dambulla Cave Temple Guided Visit",
          url: "https://www.getyourguide.com/sigiriya-l104870/",
          badge: "UNESCO Heritage"
        }
      },
      {
        day: 2,
        title: "Sigiriya Lion Rock & Afternoon Elephant Gathering Safari",
        driveTime: "1.5 Hours total local transit",
        distance: "45 km",
        route: "Sigiriya → Pidurangala → Minneriya / Kaudulla National Park",
        morning: "06:30 AM early climb of Sigiriya Lion Rock Fortress before midday heat and tourist bus queues. Explore the mirror wall and water gardens.",
        afternoon: "Your driver coordinates with local wildlife trackers to determine whether Minneriya or Kaudulla has the highest elephant count today.",
        evening: "Board a private 4x4 open-top jeep at 02:30 PM. Watch elephant clans and calves gather at the reservoir shore until sunset.",
        highlightExcursion: {
          title: "Minneriya / Kaudulla Private 4x4 Elephant Safari",
          url: "https://www.getyourguide.com/sigiriya-l104870/minneriya-or-kaudulla-national-park-elephant-safari-t417253/?partner_id=QOSQVIQ&utm_medium=online_publisher&cmp=lwf_itin7_safari",
          badge: "Wildlife Highlight"
        }
      },
      {
        day: 3,
        title: "Cultural Triangle to Kandy via Spice Corridors",
        driveTime: "2.5 – 3.0 Hours",
        distance: "92 km",
        route: "Sigiriya → Matale → Kandy Royal City",
        morning: "Scenic drive south into the central hills. Stop at Nalanda Gedige, Sri Lanka's unique hybrid Hindu-Buddhist stone shrine.",
        afternoon: "Arrive in Kandy. Visit Peradeniya Royal Botanical Gardens featuring giant Javan fig trees and orchid houses.",
        evening: "Attend the evening puja ceremony at the Temple of the Sacred Tooth Relic (Sri Dalada Maligawa) beside Kandy Lake."
      },
      {
        day: 4,
        title: "Tea Country Valleys & British Heritage Nuwara Eliya",
        driveTime: "2.5 Hours",
        distance: "78 km",
        route: "Kandy → Ramboda Falls (A5) → Nuwara Eliya (Little England)",
        morning: "Climb through emerald Ceylon tea plantations. Stop at Ramboda Falls viewpoint and an authentic operating tea factory for freshly brewed Orange Pekoe.",
        afternoon: "Explore Nuwara Eliya's colonial post office, Gregory Lake, and Victoria Park at 1,868m elevation.",
        evening: "Savor a warm dinner in cool mountain climate (~12–16°C). Stay in a heritage colonial bungalow or boutique tea estate."
      },
      {
        day: 5,
        title: "Scenic Highland Train to Ella & Nine Arch Bridge",
        driveTime: "Driver: 2.0h (Luggage) | Train: 2.5h (You)",
        distance: "65 km",
        route: "Nuwara Eliya (Nanu Oya Station) → Scenic Train → Ella",
        morning: "Your driver drops you at Nanu Oya station at 11:30 AM for the legendary train ride, keeping all heavy luggage securely in the car.",
        afternoon: "Ride the train across mountain viaducts. Driver meets you on Ella station platform at 02:30 PM and transfers you to your boutique villa.",
        evening: "Short sunset hike to the iconic Nine Arch Bridge to watch the blue train pass through the jungle gorge.",
        highlightExcursion: {
          title: "Kandy to Ella Scenic Train Ride Allocation",
          url: "https://www.getyourguide.com/kandy-l2093/from-kandy-nuwara-eliya-drop-ella-train-ride-day-trip-t1451387/?partner_id=QOSQVIQ&utm_medium=online_publisher&cmp=lwf_itin7_train",
          badge: "Pre-Reserved Seats"
        }
      },
      {
        day: 6,
        title: "Ella Gap Descent & Transit Safari in Udawalawe",
        driveTime: "4.0 Hours total driving",
        distance: "175 km",
        route: "Ella → Ravana Falls → Udawalawe National Park → Mirissa / Weligama",
        morning: "08:30 AM departure from Ella. Stop at Ravana Falls for morning photographs as mountain mist clears.",
        afternoon: "10:30 AM: Switch into a private 4x4 jeep at Udawalawe National Park while your chauffeur guards your luggage. Experience 3 hours of wild elephant tracking.",
        evening: "Rejoin your private car at 02:15 PM and continue south. Reach your beachfront resort in Mirissa or Weligama by 04:30 PM in time for sunset cocktails."
      },
      {
        day: 7,
        title: "Galle Dutch Fort & Southern Coastal Expressway Drop",
        driveTime: "2.5 Hours via E01 Expressway",
        distance: "155 km",
        route: "Mirissa / Weligama → Galle Dutch Fort → CMB Airport / Colombo Hotel",
        morning: "Leisurely beach morning or optional seasonal ethical whale watching cruise in Mirissa.",
        afternoon: "Explore Galle Fort's 17th-century cobblestone streets, colonial lighthouses, and artisan boutiques with your driver holding your bags.",
        evening: "Fast expressway cruise (E01) directly to Colombo Bandaranaike International Airport (CMB) for your flight home, or drop-off at your Colombo city hotel."
      }
    ],
    faqs: [
      {
        q: "How much does a private car and driver cost for this 7-day itinerary?",
        a: `A comfortable air-conditioned hybrid sedan (Toyota Prius / Axio) costs $560 USD for all 7 days ($80/day). For 4–6 passengers, an executive mini-van is $805 USD total ($115/day). Fuel (${CANONICAL_KM_PER_DAY} km/day pooled, 0% buffer), expressway tolls, and the driver's own meals and lodging are completely covered.`
      },
      {
        q: "Can we customize this itinerary or add extra beach days?",
        a: "Yes! Because LankaWayfinder provides strictly vehicle and driver service without hotel lock-in, you can adjust daily stops, add extra days in Ella, or end with a 3-day beach stay in Tangalle or Mirissa."
      }
    ]
  },
  {
    slug: "10-days-sri-lanka-classic-route-cost",
    title: "10-Day Sri Lanka Grand Heritage & Wildlife Itinerary (2026)",
    seoTitle: "10-Day Sri Lanka Private Driver Circuit (2026): Costs",
    seoDescription: "10-day Sri Lanka grand heritage & safari chauffeur loop. Fixed 2026 vehicle + driver fares ($600–$1,300), fuel, tolls, driver lodging & zero detours.",
    updatedDate: "2026-11-23",
    shortTitle: "10-Day Grand Circuit",
    durationDays: 10,
    totalKm: "~1,100 km",
    overview: "The comprehensive island expedition. Adds ancient ruins in Anuradhapura or Polonnaruwa, Horton Plains World's End trekking, leopard safari in Yala, and south coast ocean relaxation to the classic route.",
    idealFor: "Travelers with a full holiday window seeking deep archaeological immersion, high-altitude trekking, and double safari adventures.",
    routeCorridor: "Negombo → Anuradhapura → Sigiriya → Kandy → Nuwara Eliya → Horton Plains → Ella → Yala → Mirissa → Galle → Colombo",
    image: "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80",
    vehicleRates: {
      compact: formatTierDaysRate("compact", 10),
      sedan: formatTierDaysRate("sedan", 10),
      minivan: formatTierDaysRate("minivan", 10),
      hiace: formatTierDaysRate("hiace", 10),
    },
    highlights: [
      "Sacred Bodhi Tree and towering white stupas of ancient Anuradhapura",
      "Sigiriya Rock Fortress and Minneriya Elephant Gathering",
      "World's End sheer 880m precipice hike at Horton Plains National Park",
      "Scenic mountain railway from Nanu Oya to Ella",
      "Leopard and sloth bear safari in Yala National Park",
      "Whale watching and stilt fishermen along the southern coastline"
    ],
    roadAdvice: [
      "10 days allows a relaxed 2-night stay in Sigiriya, 2 nights in Ella, and 2 nights on the beach, reducing daily travel fatigue.",
      "Book Horton Plains early: Entry gate opens at 06:00 AM and clouds roll in over World's End by 09:30 AM.",
      `1,100 km is included in our 10-day rate (${CANONICAL_KM_PER_DAY} km/day pooled, 0% buffer), with clear per-km rates for extra detours.`
    ],
    calculatorPreset: {
      itinerary: "10day",
      vehicle: "sedan"
    },
    days: [
      {
        day: 1,
        title: "Arrival in Colombo / Negombo Beach",
        driveTime: "30 Minutes",
        distance: "18 km",
        route: "CMB Airport → Negombo Beach",
        morning: "Driver pickup at CMB Airport. Transfer to a relaxing Negombo beach hotel.",
        afternoon: "Recover from jet lag by the ocean pool or stroll the colonial Negombo canal.",
        evening: "Fresh seafood dinner by the beach while discussing your trip route with your chauffeur."
      },
      {
        day: 2,
        title: "Anuradhapura Ancient Capital to Sigiriya",
        driveTime: "4.0 Hours",
        distance: "165 km",
        route: "Negombo → Anuradhapura Sacred City → Sigiriya",
        morning: "Drive north to Anuradhapura. Visit the sacred Jaya Sri Maha Bodhi tree, planted in 288 BC.",
        afternoon: "Marvel at Ruwanwelisaya stupa and ancient monastery stone baths.",
        evening: "Continue to your Sigiriya forest lodge for a relaxing dinner."
      },
      {
        day: 3,
        title: "Sigiriya Rock & Minneriya Elephant Gathering",
        driveTime: "1.5 Hours",
        distance: "40 km",
        route: "Sigiriya → Lion Rock → Minneriya Safari",
        morning: "Early climb of Sigiriya Lion Rock Fortress. Admire the 5th-century frescoes.",
        afternoon: "Private 4x4 open-top jeep safari to watch wild elephant herds at Minneriya or Kaudulla.",
        evening: "Stargazing and dinner at your Sigiriya hotel."
      },
      {
        day: 4,
        title: "Dambulla Caves & Royal City of Kandy",
        driveTime: "2.5 Hours",
        distance: "90 km",
        route: "Sigiriya → Dambulla Cave Temples → Kandy",
        morning: "Explore Dambulla's 5 gilded cave shrines carved into a monolithic granite ridge.",
        afternoon: "Scenic drive into Kandy. Visit Peradeniya Royal Botanical Gardens.",
        evening: "Evening cultural drum show and Tooth Relic Temple ceremony beside Kandy Lake."
      },
      {
        day: 5,
        title: "Tea Country Valleys & Nuwara Eliya",
        driveTime: "2.5 Hours",
        distance: "78 km",
        route: "Kandy → Ramboda Falls → Nuwara Eliya",
        morning: "Ascend winding mountain passes through tea estates. Tour an operational tea factory.",
        afternoon: "Walk around Gregory Lake and colonial Nuwara Eliya.",
        evening: "Cozy dinner near the fireplace in the cool highland air."
      },
      {
        day: 6,
        title: "Horton Plains World's End & Train to Ella",
        driveTime: "Driver: 3h | Train: 2.5h",
        distance: "85 km",
        route: "Nuwara Eliya → Horton Plains (06:00 AM) → Nanu Oya Train → Ella",
        morning: "05:30 AM departure for Horton Plains hike to World's End and Baker's Falls.",
        afternoon: "Board the scenic observation train at Nanu Oya. Driver transports bags to Ella.",
        evening: "Arrive in Ella; relax at a hilltop cafe overlooking Ella Gap."
      },
      {
        day: 7,
        title: "Ella Nine Arch Bridge & Little Adam's Peak",
        driveTime: "Local transit",
        distance: "25 km",
        route: "Ella Valley",
        morning: "Hike to Little Adam's Peak for sunrise views across Ella Rock.",
        afternoon: "Watch the colonial trains cross the iconic Nine Arch Bridge.",
        evening: "Leisurely evening enjoying Ella's lively international dining scene."
      },
      {
        day: 8,
        title: "Descent to Yala National Park & Leopard Safari",
        driveTime: "3.5 Hours",
        distance: "128 km",
        route: "Ella → Ravana Falls → Wellawaya → Yala / Tissamaharama",
        morning: "Descend from Ella past Ravana Falls into the arid southern plains.",
        afternoon: "02:30 PM private 4x4 safari in Yala National Park tracking leopards, bears, and crocodiles.",
        evening: "Stay in a luxury safari camp or lakeview lodge near Tissamaharama."
      },
      {
        day: 9,
        title: "South Coast Beaches to Galle Dutch Fort",
        driveTime: "2.5 Hours",
        distance: "120 km",
        route: "Yala → Tangalle → Mirissa → Galle Dutch Fort",
        morning: "Coastal drive past Tangalle and Weligama Bay. See traditional stilt fishermen.",
        afternoon: "Explore Galle Fort's historic ramparts, artisan boutiques, and maritime museums.",
        evening: "Seafood dinner on Galle Fort ramparts overlooking the Indian Ocean."
      },
      {
        day: 10,
        title: "Southern Expressway to Colombo / Airport Drop",
        driveTime: "2.5 Hours via E01",
        distance: "155 km",
        route: "Galle → E01 Expressway → CMB Airport",
        morning: "Last morning swim or souvenir shopping in Galle.",
        afternoon: "Fast cruising via Southern Expressway directly to Colombo Airport departures gate."
      }
    ],
    faqs: [
      {
        q: "What is the total driver fare for this 10-day tour?",
        a: `A comfortable Toyota hybrid sedan with driver is $800 USD ($80/day) for the entire 10 days. An executive KDH mini-van is $1,150 USD ($115/day) total. Includes fuel (up to ${CANONICAL_KM_PER_DAY} km/day pooled, 0% buffer), driver's food & accommodation, expressway tolls, and vehicle parking charges. Anything else is not included.`
      }
    ]
  },
  {
    slug: "5-days-sri-lanka-express-driver-route",
    title: "5-Day Sri Lanka Highlights: Cultural Triangle & Hill Country Express (2026)",
    seoTitle: "5-Day Sri Lanka Private Driver Route (2026): From $300",
    seoDescription: "5-day Sri Lanka chauffeur route: Sigiriya, Kandy, Ella train luggage relay & South Coast drop. Fixed vehicle + driver rates ($300–$650), tolls included.",
    updatedDate: "2026-11-23",
    shortTitle: "5-Day Highlights Express",
    durationDays: 5,
    totalKm: "~550 km",
    overview: "Designed for travelers with limited vacation days who want to experience the core highlights: Sigiriya Rock, elephant safari, Kandy Tooth Relic Temple, tea highlands, and scenic train without wasting a single hour.",
    idealFor: "Short-break travelers, business stopovers, and visitors continuing onward to the Maldives.",
    routeCorridor: "CMB Airport → Sigiriya → Kandy → Nuwara Eliya → Colombo Airport / South Coast",
    image: "https://images.unsplash.com/photo-1566296314736-6eaac1ca0cb9?auto=format&fit=crop&w=1200&q=80",
    vehicleRates: {
      compact: formatTierDaysRate("compact", 5),
      sedan: formatTierDaysRate("sedan", 5),
      minivan: formatTierDaysRate("minivan", 5),
      hiace: formatTierDaysRate("hiace", 5),
    },
    highlights: [
      "Sigiriya Lion Rock Fortress climb & Dambulla cave murals",
      "Private 4x4 elephant safari at Minneriya or Kaudulla",
      "Temple of the Tooth and cultural traditions in Kandy",
      "Scenic tea country drive and waterfalls to Nuwara Eliya"
    ],
    roadAdvice: [
      "Focus on the central spine (Sigiriya-Kandy-Nuwara Eliya) to avoid spending more than 3 hours in the car on any given day.",
      "Pre-book your chauffeur so they are waiting at Colombo Airport the minute your flight touches down."
    ],
    calculatorPreset: {
      itinerary: "5day",
      vehicle: "sedan"
    },
    days: [
      {
        day: 1,
        title: "Airport to Sigiriya via Dambulla",
        driveTime: "3.5 Hours",
        distance: "148 km",
        route: "CMB Airport → Kurunegala → Dambulla Caves → Sigiriya",
        morning: "Arrival and swift Central Expressway transit.",
        afternoon: "Explore Dambulla Caves with luggage safely locked in vehicle.",
        evening: "Dinner overlooking Sigiriya Rock."
      },
      {
        day: 2,
        title: "Sigiriya Lion Rock & Elephant Safari",
        driveTime: "1.5 Hours",
        distance: "40 km",
        route: "Sigiriya → Minneriya National Park",
        morning: "Early climb of Sigiriya Lion Rock.",
        afternoon: "Private open-top 4x4 elephant gathering safari.",
        evening: "Relax at your resort."
      },
      {
        day: 3,
        title: "Cultural Triangle to Kandy",
        driveTime: "2.5 Hours",
        distance: "90 km",
        route: "Sigiriya → Matale → Kandy",
        morning: "Scenic drive into Kandy hills.",
        afternoon: "Peradeniya Royal Botanical Gardens.",
        evening: "Puja ceremony at Temple of the Sacred Tooth Relic."
      },
      {
        day: 4,
        title: "Kandy to Nuwara Eliya Tea Country",
        driveTime: "2.5 Hours",
        distance: "78 km",
        route: "Kandy → Ramboda Falls → Nuwara Eliya",
        morning: "Drive through emerald tea estates and visit a tea factory.",
        afternoon: "Sightseeing in colonial Nuwara Eliya.",
        evening: "Cozy highland dinner."
      },
      {
        day: 5,
        title: "Descent to Colombo / CMB Airport or Beach Drop",
        driveTime: "4.5 Hours",
        distance: "165 km",
        route: "Nuwara Eliya → Kithulgala (White Water Valley) → CMB Airport",
        morning: "Scenic descent past tea estates and St. Clair's Falls.",
        afternoon: "Lunch at Kithulgala alongside the Kelani River.",
        evening: "Direct drop at Colombo Airport for departure or transfer to your beach hotel."
      }
    ],
    faqs: [
      {
        q: "What is the cost for a 5-day car and driver?",
        a: `A private hybrid sedan is $400 USD total ($80/day). An executive minivan is $575 USD total ($115/day). Includes all fuel (${CANONICAL_KM_PER_DAY} km/day pooled, 0% buffer), tolls, and driver lodging.`
      }
    ]
  }
];

export function getItineraryBySlug(slug: string): ItineraryData | undefined {
  return itinerariesData.find(i => i.slug === slug);
}
