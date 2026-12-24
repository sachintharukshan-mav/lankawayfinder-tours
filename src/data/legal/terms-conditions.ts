import type { SupportedLanguage } from '../../i18n/languages';

export interface TermsRuleCard {
  title: string;
  body: string;
}

export interface TermsBullet {
  label: string;
  body: string;
}

export interface TermsCopy {
  title: string;
  desc: string;
  heading: string;
  lead: string;
  lastUpdatedLabel: string;
  summaryTitle: string;
  summaryBody: string;
  s1Title: string;
  s1Cards: TermsRuleCard[];
  s2Title: string;
  s2Bullets: TermsBullet[];
  s3Title: string;
  s3Cards: TermsRuleCard[];
  s4Title: string;
  s4Cards: TermsRuleCard[];
  s5Title: string;
  s5Bullets: TermsBullet[];
  s6Title: string;
  s6Body1: string;
  s6Body2: string;
  s7Title: string;
  s7Body1: string;
  s7ContactLead: string;
  privacyCrossLinkPrefix: string;
  privacyCrossLinkLabel: string;
  disclosureCrossLinkLabel: string;
}

export const termsContent: Record<SupportedLanguage, TermsCopy> = {
  en: {
    title: 'Terms, Cancellations & IPG Refunds (2026) | LankaWayfinder',
    desc: 'Official 2026 LankaWayfinder booking terms: vehicle + driver scope, 100% Dialog Genie IPG checkout, 24h transfer & 72h multi-day cancellation refunds.',
    heading: 'Terms & Conditions',
    lead: 'Clear legal terms governing direct private chauffeur transfers and multi-day vehicle charters booked on LankaWayfinder.tours, alongside our separation from independent affiliate partners.',
    lastUpdatedLabel:
      'Effective Date: November 2026 • Trading Name: LankaWayfinder.tours • Country of Domicile: Democratic Socialist Republic of Sri Lanka',
    summaryTitle: 'Terms at a Glance',
    summaryBody:
      'Direct bookings on LankaWayfinder.tours cover strictly Vehicle + Licensed Driver Only (never hotels, safaris, or entrance tickets). Payments are 100% prepaid in LKR via TLS/256-bit SSL encrypted Dialog Genie Business IPG. Point-to-Point transfers include 100% free refund >= 24h before pickup; Multi-Day charters (3–14d) include 100% free refund >= 72h before Day 1 pickup and 50% refund between 24h–72h. Approved refunds settle strictly to the original card/account within 5–7 working days (automated IPG reversals apply within 60 days of payment).',
    s1Title: '1. Scope of Services & Contracting Parties',
    s1Cards: [
      {
        title: 'Direct Private Chauffeur & Transfer Charter (Vehicle + Driver Only)',
        body: 'LankaWayfinder.tours operates private point-to-point airport transfers and 3–14 day private chauffeur charters across Sri Lanka. Your confirmed booking covers an insured air-conditioned vehicle and a licensed English-speaking chauffeur for your selected route. We do not sell, bundle, or include traveler accommodation, meals, 4x4 safari jeeps, scenic train tickets, entrance fees, or compulsory shopping detours.',
      },
      {
        title: 'Third-Party Affiliate Partner Bookings (GetYourGuide & Trip.com)',
        body: 'Curated wildlife safaris, Kandy–Ella scenic rail experiences, cultural tours (GetYourGuide Partner ID: QOSQVIQ), and hotel recommendations (Trip.com Alliance ID: 11096275) link out to independent third-party platforms. Any booking you complete on those platforms forms a direct contract with GetYourGuide, Trip.com, or the listed operator, subject solely to their payment, modification, and cancellation terms.',
      },
    ],
    s2Title: '2. Transfer Zones, Multi-Day Mileage & Upfront Fixed Pricing',
    s2Bullets: [
      {
        label: 'Point-to-Point Airport Transfers (35 km CMB Dispatch, Notice & Direct Route):',
        body: 'Online point-to-point single-leg bookings must start or end within 35 km of Bandaranaike International Airport (CMB / Katunayake / Negombo / Colombo) and require at least 2 hours advance notice for pickups within 35 km of CMB (4 hours for pickups outside 35 km). Routes located entirely outside the 35 km airport zone, immediate short-notice requests, or bookings more than 12 months ahead require WhatsApp confirmation (+94 77 405 2202). Transfers cover direct point-to-point transport (one 15-minute refreshment stop included); sightseeing detours or extra waiting require prior approval and are billed separately.',
      },
      {
        label: 'Multi-Day Chauffeur Hire (3–14 Consecutive Days, 110 km/Day, 24h Notice & Base Zone):',
        body: 'Multi-day daily rates (Economy Compact Hatchback $60/day, Comfort Hybrid Sedan $80/day, Executive KDH Mini-Van $115/day, Grand High-Roof Commuter Van $130/day) run on consecutive calendar days (no skipped middle days or reduced rest-day rates) and include 110 km/day pooled pickup-to-dropoff across your tour (e.g., 330 km for 3 days up to 1,540 km for 14 days). Instant online multi-day checkout is available up to 12 months ahead, requires at least 24 hours notice before Day 1 pickup, averages <= 250 km/day for driver safety, and covers starts/ends within 160 km by road of Katunayake (max 180 km combined; one-way ends 121–160 km from Katunayake such as Galle or Sigiriya require >= 5 tour days). Other routes are quoted via WhatsApp (+94 77 405 2202) or email.',
      },
      {
        label: 'Extended Mileage, Exact Odometer Limit & Unbooked Remote Drop-Offs:',
        body: 'Where your mapped route—including an optional return leg to your Day 1 pickup—exceeds tourDays × 110 km, the excess mapped mileage is pre-calculated upfront at your vehicle rate ($0.35/km Compact, $0.40/km Sedan, $0.50/km Executive Mini-Van, $0.55/km Grand Van) into your fixed prepaid fare. Your prepaid mileage (tourDays × 110 km or your longer mapped route) is the exact pickup-to-dropoff odometer limit (0% free buffer); any excess km verified via a joint Day 1 and final-day dashboard odometer photo is billed at the same per-km rate at drop-off. Unbooked route changes ending more than 160 km from Katunayake (CMB) require dispatch approval and are billed for both actual odometer excess and the driver’s return-to-Katunayake positioning mileage at the vehicle extra-km rate.',
      },
      {
        label: 'What Your Charter Fare Includes, 12h Duty Window, Pre-Departure Details & Zero Commission Detours:',
        body: 'Every direct charter fare includes the private air-conditioned vehicle, SLTDA-vetted licensed driver, route fuel up to your prepaid km limit, driver meals and driver overnight lodging, Sri Lanka Expressway tolls (E01/E02/E03/E04), and vehicle/airport parking fees. Standard multi-day chauffeur duty covers up to 12 hours per day to preserve driver safety rest (extended late-night/overtime waiting beyond 12 hours is subject to driver availability at $5/hr or LKR 1,500/hr). Your assigned driver’s name, WhatsApp number, and vehicle photo are sent at least 24 hours before departure. Forced stops at spice gardens, gem shops, or commission venues are strictly prohibited. Tips are optional.',
      },
    ],
    s3Title: '3. 100% Prepaid Checkout, TLS Security & Currency Settlement',
    s3Cards: [
      {
        title: 'TLS / 256-Bit SSL Encrypted Dialog Genie Business IPG',
        body: 'All online chauffeur bookings require 100% advance payment processed through Dialog Genie Business Internet Payment Gateway (operated by Dialog Finance PLC, Sri Lanka). Checkout transmits over TLS/256-bit SSL encryption and executes inside the PCI-compliant hosted IPG portal; LankaWayfinder.tours never collects, inspects, or stores raw card numbers or CVV codes. No Merchant Discount Rate (MDR) surcharge is added at checkout, and bookings confirm only once payment settles.',
      },
      {
        title: 'USD Quotes, Exact LKR Settlement & Digital Vouchers',
        body: 'Charters are quoted in USD and settled in Sri Lankan Rupees (LKR) using the live ECB/Frankfurter reference exchange rate locked at checkout initiation. Refunds always return the exact charged LKR amount (never recalculated at future spot FX rates). Confirmed bookings receive an instant booking reference, email receipt/record, and official invoice/voucher page (/booking-confirmation/).',
      },
    ],
    s4Title: '4. Split Cancellation Rules & Dialog Genie IPG Refunds',
    s4Cards: [
      {
        title: 'Point-to-Point Transfers (≥ 24h) vs Multi-Day Charters (≥ 72h / 24–72h)',
        body: 'Calculated in Asia/Colombo time (UTC+05:30): Point-to-Point transfers cancelled at least 24 hours before pickup receive a 100% full refund (< 24h non-refundable, with free time adjustments for notified airline delays). Multi-Day charters (3–14 days) cancelled >= 72 hours before Day 1 pickup receive a 100% full refund; cancellations between 24 and 72 hours before Day 1 qualify for a 50% partial refund (or optional 100% date-change credit within 12 months); cancellations < 24 hours or early trip curtailment by travelers are non-refundable.',
      },
      {
        title: '5–7 Working Days SLA, 60-Day IPG Limit & No Cash Refunds',
        body: 'In accordance with Dialog Genie Business IPG rules, all refunds settle strictly back to the original payment card or account—cash refunds are strictly prohibited. Refunds typically appear within 5–7 working days depending on your issuing bank. Automated IPG card reversals apply to transactions settled within 60 days of original payment; cancellations of bookings paid > 60 days earlier are settled manually by our Colombo Dispatch Desk in coordination with Dialog Finance / direct bank transfer (WhatsApp +94 77 405 2202 or lankawayfinder@gmail.com).',
      },
    ],
    s5Title: '5. Waiting Windows, No-Show, Capacity & Conduct',
    s5Bullets: [
      {
        label: 'Complimentary Wait Time (90 Min CMB / 30 Min Hotels) & No-Show:',
        body: 'Airport pickups at CMB Arrivals include 90 minutes complimentary waiting time from actual flight touchdown (tracked via your submitted flight number). Hotel, villa, and train station pickups include a 30-minute complimentary grace period from scheduled pickup time. Failure to meet your driver within the grace window without contacting Dispatch (+94 77 405 2202) constitutes a non-refundable No-Show; extended waiting requires prior WhatsApp confirmation.',
      },
      {
        label: 'Passenger, Luggage & Child Safety Seat Limits:',
        body: 'Bookings are bound by licensed seating and safe luggage limits: Economy Compact (1–2 pax, 2 medium bags), Comfort Hybrid Sedan (1–3 pax, 3 bags), Executive KDH Mini-Van (1–6 pax, 6 suitcases), and Grand High-Roof KDH Van (1–9 pax, 10 suitcases). Required child/booster seats and oversized cargo (e.g. surfboards) must be specified at booking; undeclared excess may require a vehicle upgrade at your cost.',
      },
      {
        label: 'Accurate Pickup Details & Traveler Reachability:',
        body: 'Travelers must submit accurate arrival flight numbers, hotel names, dates (YYYY-MM-DD), valid email addresses, and a working WhatsApp/telephone number.',
      },
      {
        label: 'Safety, Seatbelts & Non-Smoking Rule:',
        body: 'Smoking, vaping, and illegal substances are strictly prohibited inside all vehicles. Passengers must wear fitted seatbelts and follow reasonable safety instructions under Sri Lankan traffic law.',
      },
    ],
    s6Title: '6. Breakdown Guarantee, Road Conditions & Liability',
    s6Body1:
      'Supplier Mechanical Breakdown & Dispatch Guarantee: If a mechanical issue affects your assigned vehicle, LankaWayfinder.tours will promptly dispatch a replacement vehicle of equal or higher category at no extra charge, or issue a 100% prorated refund for any unserved transfer or tour days if fulfillment becomes impossible. Driving durations are good-faith estimates subject to monsoon weather, mountain gradients, roadworks, wildlife crossings, or expressway traffic; chauffeurs retain final discretion over safe speed and routing.',
    s6Body2:
      'To the fullest extent permitted by law, LankaWayfinder.tours’ aggregate liability for any claim arising from a confirmed direct charter is capped at the total LKR/USD fare actually paid for that booking. We are not liable for missed flights, prepaid hotel nights, wildlife safari permits, rail tickets, or consequential losses resulting from inaccurate traveler details, road/weather force majeure, or third-party platforms (GetYourGuide / Trip.com). Nothing excludes mandatory statutory consumer rights under Sri Lankan law.',
    s7Title: '7. Merchant Identity, Governing Law & Dispatch Contact',
    s7Body1:
      'Trading Name: LankaWayfinder.tours • Country of Domicile: Democratic Socialist Republic of Sri Lanka (Colombo / Katunayake Dispatch Operations). Customer Support Email: lankawayfinder@gmail.com • 24/7 Telephone / WhatsApp Support: +94 77 405 2202. These Terms & Conditions and all direct charter bookings are governed by the laws of the Democratic Socialist Republic of Sri Lanka.',
    s7ContactLead:
      'Need to modify pickup timing, request an early-bird refund > 60 days after payment, or verify an invoice? Email lankawayfinder@gmail.com, message WhatsApp +94 77 405 2202, or reach us via our',
    privacyCrossLinkPrefix: 'Related legal documents:',
    privacyCrossLinkLabel: 'Privacy Policy',
    disclosureCrossLinkLabel: 'Affiliate Disclosure',
  },

  de: {
    title: 'Allgemeine Geschäftsbedingungen | LankaWayfinder.tours',
    desc: 'Offizielle Buchungsbedingungen für Chauffeur-Transfers und Rundreisen auf LankaWayfinder.tours: 24h-Transfer / 72h-Rundreise Storno, 5–7 Werktage Rückerstattung und 60-Tage-IPG-Regel.',
    heading: 'Allgemeine Geschäftsbedingungen',
    lead: 'Transparente Bedingungen für direkte Chauffeur-Transfers und mehrtägige Rundreisen auf LankaWayfinder.tours sowie klare Abgrenzung zu externen Partnerplattformen.',
    lastUpdatedLabel:
      'Stand: November 2026 • Handelsname: LankaWayfinder.tours • Sitz / Domizil: Demokratische Sozialistische Republik Sri Lanka',
    summaryTitle: 'Das Wichtigste in Kürze',
    summaryBody:
      'Direkte Chauffeur-Buchungen auf LankaWayfinder.tours umfassen ausschließlich Fahrzeug + lizenzierten Fahrer (keine Hotels, Safaris oder Eintrittskarten). Alle Online-Buchungen werden zu 100 % über das TLS/256-Bit-SSL-verschlüsselte Portal Dialog Genie Business IPG in LKR vorausbezahlt. Punkt-zu-Punkt-Transfers sind bis 24h vor Abholung zu 100 % kostenlos stornierbar; Mehrtages-Touren (3–14 Tage) erhalten 100 % Erstattung bis 72h vor Tag 1 und 50 % zwischen 24h–72h (Asia/Colombo UTC+05:30). Rückerstattungen erfolgen ausschließlich auf das ursprüngliche Zahlungsmittel in 5–7 Werktagen (automatische Kartenrückbuchung innerhalb von 60 Tagen ab Zahlung).',
    s1Title: '1. Leistungsumfang & Vertragspartner',
    s1Cards: [
      {
        title: 'Direkte Chauffeur- & Transferbuchung (Nur Fahrzeug + Fahrer)',
        body: 'LankaWayfinder.tours koordiniert private Punkt-zu-Punkt-Transfers sowie 3–14-tägige Chauffeur-Rundreisen in Sri Lanka. Enthalten sind das klimatisierte Fahrzeug und ein lizenzierter, englischsprachiger Fahrer für Ihre gebuchte Route. Unterkünfte, Mahlzeiten, Safari-Jeeps, Zugtickets, Nationalpark-/Eintrittsgelder und Trinkgelder sind ausdrücklich nicht enthalten.',
      },
      {
        title: 'Externe Partnerplattformen (GetYourGuide & Trip.com)',
        body: 'Empfohlene Safaris, Bahntickets Kandy–Ella, Tagesausflüge (GetYourGuide Partner-ID: QOSQVIQ) sowie Hotelhinweise (Trip.com Alliance-ID: 11096275) leiten auf externe Plattformen weiter. Verträge, Zahlungen und Stornobedingungen solcher Buchungen richten sich ausschließlich nach den AGB von GetYourGuide bzw. Trip.com.',
      },
    ],
    s2Title: '2. Transferzonen, Inklusivkilometer & Festpreise',
    s2Bullets: [
      {
        label: 'Flughafen- & Punkt-zu-Punkt-Transfers (35-km-CMB-Zone):',
        body: 'Einzelne Online-Punkt-zu-Punkt-Transfers müssen innerhalb von 35 km um den Bandaranaike International Airport (CMB / Katunayake / Negombo / Colombo) beginnen oder enden. Fahrten komplett außerhalb dieser 35-km-Zone erfordern eine mehrtägige Chauffeur-Miete oder individuelle Abstimmung per WhatsApp (+94 77 405 2202).',
      },
      {
        label: 'Mehrtägige Rundreisen (3–14 aufeinanderfolgende Tage, 110 km/Tag gepoolt, 24h Vorlauf & Basiszone):',
        body: 'Unsere Tagessätze (Economy Compact 60 $/Tag, Comfort Hybrid Sedan 80 $/Tag, Executive KDH Mini-Van 115 $/Tag, Grand High-Roof Van 130 $/Tag) gelten für aufeinanderfolgende Tage und enthalten 110 km pro Tag gepoolt über die gesamte Reisedauer (0 % Puffer, exaktes Kilometerlimit ab Abholung bis Rückgabe; 330 km bei 3 Tagen bis 1.540 km bei 14 Tagen). Sofortige Online-Buchung gilt bis 12 Monate im Voraus, erfordert mind. 24h Vorlauf vor Tag 1, max. 250 km/Tag im Schnitt sowie Start/Ziel innerhalb von 160 Straßen-km ab Katunayake (max. 180 km kombiniert; einfache Strecken 121–160 km ab Katunayake wie Galle oder Sigiriya ab 5 Tourtagen).',
      },
      {
        label: 'Vorab berechnete Mehrkilometer, exakter Kilometerstand & ungeplante Fernabgaben:',
        body: 'Überschreitet Ihre geprüfte Straßenroute (inkl. optionaler Rückfahrt zum Abholort von Tag 1) das Kontingent von Reisetage × 110 km, werden Mehrkilometer vorab zum Festpreis der Fahrzeugklasse (0,35 $/km Compact, 0,40 $/km Sedan, 0,50 $/km Mini-Van, 0,55 $/km Grand Van) fixiert. Ihr vorausbezahltes Limit gilt exakt laut Tacho-Foto an Tag 1 und am Ende (0 % Puffer); Mehrkilometer oder ungeplante Rückgaben >160 km ab Katunayake werden zum selben km-Satz inkl. Rückführung abgerechnet.',
      },
      {
        label: 'Inklusivleistungen, 12h-Dienstzeit & Verbot von Zwangsstopps:',
        body: 'Im Festpreis enthalten sind Fahrzeug, SLTDA-geprüfter Fahrer, Treibstoff bis zum vorausbezahlten km-Limit, Verpflegung und Übernachtung des Fahrers, Autobahnmaut (Expressways), Parkgebühren sowie bis zu 12 Dienststunden/Tag (Überstunden 5 $/Std. bzw. LKR 1.500/Std. nach Ruhezeit). Fahrername, WhatsApp & Fahrzeugfoto folgen mind. 24h vor Start. Zwangsstopps bei Gewürzgärten oder Provisionsläden sind strikt untersagt.',
      },
    ],
    s3Title: '3. 100 % Vorauszahlung, TLS-Sicherheit & LKR-Abrechnung',
    s3Cards: [
      {
        title: 'TLS / 256-Bit-SSL-verschlüsseltes Dialog Genie Business IPG',
        body: 'Alle Online-Chauffeurbuchungen erfordern eine 100%ige Vorauszahlung über das von Dialog Finance PLC betriebene Zahlungsportal Dialog Genie Business IPG. Die Datenübertragung erfolgt per TLS/256-Bit-SSL innerhalb der gehosteten, PCI-konformen Zahlungsumgebung; LankaWayfinder.tours speichert keine Kreditkartennummern oder CVV-Codes und erhebt keine MDR-Kartenzuschläge.',
      },
      {
        title: 'USD-Kalkulation, exakte LKR-Abrechnung & Voucher',
        body: 'Preise werden in USD kalkuliert und auf Basis des aktuellen EZB/Frankfurter-Referenzkurses zum Checkout-Zeitpunkt in Sri-Lanka-Rupien (LKR) abgerechnet. Erstattungen erfolgen stets exakt im abgerechneten LKR-Betrag. Nach erfolgreicher Zahlung erhalten Sie sofort Buchungsnummer, Rechnung und Chauffeur-Voucher (/booking-confirmation/).',
      },
    ],
    s4Title: '4. Gestaffelte Stornobedingungen & Dialog-Genie-Rückerstattungen',
    s4Cards: [
      {
        title: 'Transfers (≥ 24h) vs. Mehrtages-Touren (≥ 72h / 24–72h)',
        body: 'Maßgeblich ist Ortszeit Sri Lanka (Asia/Colombo UTC+05:30): Punkt-zu-Punkt-Transfers sind bis 24h vor Abholung mit 100 % Erstattung stornierbar (< 24h nicht erstattungsfähig; kostenlose Zeitverschiebung bei gemeldeten Flugverspätungen). Mehrtages-Touren (3–14 Tage) erhalten >= 72h vor Tag 1 volle 100 % Erstattung, zwischen 24h und 72h vor Tag 1 eine 50-%-Teilerstattung (alternativ 100 % Reiseguthaben für 12 Monate); Stornos < 24h oder vorzeitiger Reiseabbruch sind nicht erstattungsfähig.',
      },
      {
        title: '5–7 Werktage Frist, 60-Tage-IPG-Fenster & Verbot von Barauszahlungen',
        body: 'Gemäß Dialog-Genie-Vorgaben erfolgen Rückerstattungen ausschließlich auf die ursprünglich belastete Karte/Kontoverbindung – Barauszahlungen sind strikt ausgeschlossen. Die Gutschrift dauert i. d. R. 5–7 Werktage. Automatisierte IPG-Kartenrückbuchungen gelten für Transaktionen innerhalb von 60 Tagen ab Zahlungsdatum; bei Zahlungen älter als 60 Tage koordiniert unser Dispatch-Desk die Auszahlung manuell über Dialog Finance bzw. Banküberweisung.',
      },
    ],
    s5Title: '5. Wartezeiten, No-Show, Kapazität & Bordregeln',
    s5Bullets: [
      {
        label: 'Kostenlose Wartezeit (90 Min CMB / 30 Min Hotel) & No-Show:',
        body: 'Flughafenabholungen (CMB) beinhalten 90 Minuten kostenlose Wartezeit ab tatsächlicher Landung (Flugnummer wird getrackt); Hotel-/Bahnhofsabholungen beinhalten 30 Minuten Kulanz. Erscheint der Gast danach ohne Nachricht an Dispatch (+94 77 405 2202) nicht, gilt die Fahrt als No-Show (keine Erstattung).',
      },
      {
        label: 'Personen-, Gepäck- & Kindersitzgrenzen:',
        body: 'Economy Compact: 1–2 Pers. / 2 Taschen; Comfort Hybrid Sedan: 1–3 Pers. / 3 Koffer; Executive KDH Mini-Van: 1–6 Pers. / 6 Koffer; Grand High-Roof Van: 1–9 Pers. / 10 Koffer. Kindersitze und Sondergepäck müssen vorab angegeben werden.',
      },
      {
        label: 'Korrekte Abholdaten & Erreichbarkeit:',
        body: 'Reisende sind für korrekte Flugnummern, Hotelnamen, E-Mail-Adressen und eine erreichbare WhatsApp-/Telefonnummer verantwortlich.',
      },
      {
        label: 'Sicherheit & Rauchverbot:',
        body: 'In sämtlichen Fahrzeugen gilt absolutes Rauchverbot (inkl. E-Zigaretten). Anschnallgurte sind gemäß sri-lankischem Verkehrsrecht anzulegen.',
      },
    ],
    s6Title: '6. Ersatzfahrzeug-Garantie, Straßenverhältnisse & Haftung',
    s6Body1:
      'Ersatz- & Ausfallgarantie: Bei technischen Fahrzeugproblemen stellt LankaWayfinder.tours umgehend ein gleich- oder höherwertiges Ersatzfahrzeug ohne Aufpreis oder erstattet nicht erbrachte Tage/Fahrten zu 100 %. Angegebene Fahrzeiten sind Richtwerte; Bergstraßen, Monsunregen, Straßenarbeiten oder Wildtiere können Zeiten verlängern.',
    s6Body2:
      'Soweit gesetzlich zulässig, ist unsere Haftung auf den tatsächlich gezahlten Fahrpreis begrenzt. Für verpasste Flüge, Hotelstornokosten oder Drittanbieter-Leistungen (GetYourGuide / Trip.com) haften wir nicht. Zwingende gesetzliche Verbraucherrechte bleiben unberührt.',
    s7Title: '7. Unternehmensangaben, Recht & Kontakt',
    s7Body1:
      'Handelsname: LankaWayfinder.tours • Domizil: Demokratische Sozialistische Republik Sri Lanka (Colombo/Katunayake Dispatch) • E-Mail: lankawayfinder@gmail.com • 24/7 Telefon / WhatsApp: +94 77 405 2202. Es gilt das Recht Sri Lankas.',
    s7ContactLead:
      'Fragen zu Buchungen, Rückerstattungen nach > 60 Tagen oder diesen AGB? Schreiben Sie an lankawayfinder@gmail.com, über WhatsApp (+94 77 405 2202) oder nutzen Sie unsere Seite',
    privacyCrossLinkPrefix: 'Weitere rechtliche Hinweise:',
    privacyCrossLinkLabel: 'Datenschutzerklärung',
    disclosureCrossLinkLabel: 'Partner-Offenlegung',
  },

  fr: {
    title: 'Conditions Générales | LankaWayfinder.tours',
    desc: 'Conditions officielles pour transferts privés et circuits multi-jours sur LankaWayfinder.tours : annulation 24h (transfert) / 72h (multi-jours), sécurité TLS Dialog Genie, remboursement 5–7 jours ouvrés et limite IPG 60 jours.',
    heading: 'Conditions Générales',
    lead: 'Conditions transparentes régissant les réservations directes de véhicules avec chauffeur privé sur LankaWayfinder.tours et distinction avec nos partenaires affiliés.',
    lastUpdatedLabel:
      'Entrée en vigueur : Novembre 2026 • Dénomination : LankaWayfinder.tours • Pays de domicile : République socialiste démocratique du Sri Lanka',
    summaryTitle: 'L’essentiel en un coup d’œil',
    summaryBody:
      'Les réservations directes sur LankaWayfinder.tours couvrent strictement le véhicule climatisé et le chauffeur agréé (sans hôtels, safaris ni billets inclus). Paiement à 100 % en LKR via Dialog Genie Business IPG chiffré TLS/256-bit SSL. Transferts Point à Point : remboursement 100 % jusqu’à 24h avant la prise en charge. Circuits Multi-Jours (3–14j) : remboursement 100 % >= 72h avant le Jour 1 et 50 % entre 24h–72h (Asia/Colombo UTC+05:30). Remboursements vers la carte d’origine uniquement sous 5 à 7 jours ouvrés (annulations automatiques par carte limitées à 60 jours après paiement).',
    s1Title: '1. Étendue des services & parties contractantes',
    s1Cards: [
      {
        title: 'Transferts & circuits avec chauffeur privé (Véhicule + Chauffeur uniquement)',
        body: 'LankaWayfinder.tours coordonne des transferts aéroport point à point ainsi que des mises à disposition privées de 3 à 14 jours au Sri Lanka. Votre tarif inclut le véhicule climatisé et un chauffeur anglophone agréé pour l’itinéraire réservé. Sont exclus : hébergements, repas des voyageurs, jeeps 4x4 de safari, billets de train, droits d’entrée aux sites et pourboires.',
      },
      {
        title: 'Réservations partenaires indépendantes (GetYourGuide & Trip.com)',
        body: 'Les liens vers les safaris, trains panoramiques Kandy–Ella, visites guidées (GetYourGuide Partner ID : QOSQVIQ) et hôtels (Trip.com Alliance ID : 11096275) vous redirigent vers des plateformes tierces. Toute réservation conclue sur ces sites relève exclusivement de leurs propres conditions générales et politiques de remboursement.',
      },
    ],
    s2Title: '2. Zones de transfert, kilométrage inclus & prix fixes',
    s2Bullets: [
      {
        label: 'Transferts Point à Point (Règle des 35 km autour de CMB) :',
        body: 'Tout transfert simple réservé en ligne doit partir de ou arriver dans un rayon de 35 km autour de l’aéroport international Bandaranaike (CMB / Katunayake / Negombo / Colombo). Les trajets entièrement situés hors de cette zone nécessitent une formule Multi-Jours ou une confirmation via WhatsApp (+94 77 405 2202).',
      },
      {
        label: 'Circuits Multi-Jours (3–14 jours consécutifs, 110 km/jour cumulés, préavis 24h & zone de base) :',
        body: 'Les tarifs journaliers (Compact Économique 60 $/j, Berline Hybride Confort 80 $/j, Mini-Van Exécutif KDH 115 $/j, Grand Van Toit Haut 130 $/j) s’appliquent sur des jours consécutifs et incluent un forfait cumulé de 110 km/jour (0 % de marge, limite compteur exacte de la prise en charge à la dépose ; de 330 km pour 3 jours à 1 540 km pour 14 jours). La réservation directe en ligne couvre jusqu’à 12 mois d’avance, exige au moins 24h de préavis avant le Jour 1, <= 250 km/jour en moyenne, et un départ/arrivée à <= 160 km par route de Katunayake (max 180 km cumulés ; trajets aller simple 121–160 km tels que Galle ou Sigiriya à partir de 5 jours).',
      },
      {
        label: 'Kilomètres supplémentaires, compteur exact & déposes éloignées non prévues :',
        body: 'Si votre itinéraire vérifié (incluant un éventuel retour au point du Jour 1) dépasse jours × 110 km, l’excédent est calculé d’avance (0,35 $/km Compact, 0,40 $/km Berline, 0,50 $/km Mini-Van, 0,55 $/km Grand Van) dans votre tarif fixe. Votre kilométrage prépayé constitue la limite exacte au compteur vérifiée par photo Jour 1 et dernier jour (0 % de marge) ; tout dépassement ou dépose non prévue >160 km de Katunayake est facturé au même tarif/km (y compris le retour à Katunayake).',
      },
      {
        label: 'Prestations incluses, amplitude 12h/jour & interdiction des arrêts commerciaux forcés :',
        body: 'Le tarif inclut le véhicule climatisé, le chauffeur certifié SLTDA, le carburant jusqu’au kilométrage prépayé, les repas et l’hébergement du chauffeur, les péages autoroutiers (Expressways), le stationnement et jusqu’à 12h de service/jour (heures supplémentaires 5 $/h ou 1 500 LKR/h sous réserve de repos). Nom du chauffeur, WhatsApp et photo du véhicule envoyés au moins 24h avant le départ. Aucun arrêt commercial forcé toléré.',
      },
    ],
    s3Title: '3. Paiement anticipé 100 %, sécurité TLS & règlement en LKR',
    s3Cards: [
      {
        title: 'Passerelle chiffrée TLS / 256-Bit SSL Dialog Genie Business IPG',
        body: 'Toutes les réservations en ligne exigent un prépaiement intégral via Dialog Genie Business IPG (Dialog Finance PLC, Sri Lanka), protégé par chiffrement TLS/256-bit SSL sur portail hébergé conforme PCI. LankaWayfinder.tours ne stocke jamais vos numéros de carte ou CVV et n’applique aucun supplément MDR.',
      },
      {
        title: 'Devis USD, règlement exact en LKR & bon numérique',
        body: 'Les tarifs sont affichés en USD et débités en LKR au taux BCE/Frankfurter figé au paiement. Tout remboursement restitue le montant exact facturé en LKR. Un reçu et un bon chauffeur (/booking-confirmation/) sont émis dès confirmation du paiement.',
      },
    ],
    s4Title: '4. Politique d’annulation différenciée & remboursements IPG',
    s4Cards: [
      {
        title: 'Transferts (≥ 24h) vs Circuits Multi-Jours (≥ 72h / 24–72h)',
        body: 'Calculé en heure locale (Asia/Colombo UTC+05:30) : Transferts Point à Point annulés >= 24h avant prise en charge = remboursement 100 % (< 24h non remboursable, ajustement gratuit en cas de retard de vol signalé). Circuits Multi-Jours (3–14j) annulés >= 72h avant le Jour 1 = remboursement 100 % ; entre 24h et 72h = remboursement partiel de 50 % (ou avoir de report de 100 % valable 12 mois) ; < 24h ou interruption anticipée du séjour par le client non remboursables.',
      },
      {
        title: 'Délai 5–7 jours ouvrés, règle IPG 60 jours & interdiction d’espèces',
        body: 'Conformément aux règles Dialog Genie IPG, les remboursements sont crédités exclusivement sur la carte ou le compte d’origine (aucun remboursement en espèces) sous 5 à 7 jours ouvrés selon la banque émettrice. Les annulations par carte IPG couvrent les transactions de moins de 60 jours ; au-delà de 60 jours, notre desk coordonne un règlement manuel avec Dialog Finance ou virement bancaire.',
      },
    ],
    s5Title: '5. Temps d’attente, non-présentation, capacité & conduite',
    s5Bullets: [
      {
        label: 'Attente gratuite (90 min CMB / 30 min Hôtel) & Non-présentation :',
        body: 'À l’aéroport CMB, 90 minutes d’attente gratuite sont incluses après l’atterrissage réel du vol (numéro suivi en direct). Aux hôtels et gares, la tolérance est de 30 minutes. Sans nouvelles passées ces délais (WhatsApp +94 77 405 2202), l’absence vaut No-Show non remboursable.',
      },
      {
        label: 'Limites de passagers, bagages & sièges enfants :',
        body: 'Compact Économique (1–2 pax, 2 bagages moyens), Berline Hybride (1–3 pax, 3 valises), Mini-Van KDH (1–6 pax, 6 valises), Grand Van KDH Toit Haut (1–9 pax, 10 valises). Sièges enfants et bagages hors gabarit doivent être déclarés à la réservation.',
      },
      {
        label: 'Exactitude des informations de prise en charge :',
        body: 'Le voyageur doit fournir des coordonnées exactes (numéro de vol, nom d’hôtel, e-mail et WhatsApp joignable).',
      },
      {
        label: 'Règles à bord et sécurité :',
        body: 'Il est strictement interdit de fumer ou vapoter à bord. Le port de la ceinture et le respect du code de la route sri-lankais sont obligatoires.',
      },
    ],
    s6Title: '6. Garantie véhicule de remplacement, force majeure & responsabilité',
    s6Body1:
      'En cas de panne mécanique, LankaWayfinder.tours dépêche rapidement un véhicule équivalent ou supérieur sans supplément, ou rembourse à 100 % les jours/trajets non effectués si le maintien est impossible. Les durées estimées dépendent des conditions météo, routes de montagne et du trafic.',
    s6Body2:
      'La responsabilité globale de LankaWayfinder.tours pour une réservation directe est limitée au montant payé pour ladite réservation. Nous ne sommes pas responsables des vols manqués, nuitées ou prestations tierces (GetYourGuide / Trip.com), sous réserve des droits légaux impératifs.',
    s7Title: '7. Identification commerciale, droit applicable & contact',
    s7Body1:
      'Nom commercial : LankaWayfinder.tours • Pays de domicile : République socialiste démocratique du Sri Lanka (Opérations Dispatch Colombo) • E-mail : lankawayfinder@gmail.com • Téléphone / WhatsApp 24/7 : +94 77 405 2202. Droit applicable : Sri Lanka.',
    s7ContactLead:
      'Une question sur votre facture, un remboursement au-delà de 60 jours ou ces conditions ? Écrivez à lankawayfinder@gmail.com, sur WhatsApp (+94 77 405 2202) ou consultez notre page',
    privacyCrossLinkPrefix: 'Documents connexes :',
    privacyCrossLinkLabel: 'Politique de Confidentialité',
    disclosureCrossLinkLabel: 'Divulgation d’affiliation',
  },

  ru: {
    title: 'Условия использования и бронирования | LankaWayfinder.tours',
    desc: 'Официальные условия LankaWayfinder.tours: только авто с водителем, отмена за 24ч (трансферы) и 72ч/50% (многодневные туры), возврат 5–7 рабочих дней на карту (окно IPG 60 дней), защита TLS/SSL.',
    heading: 'Условия использования',
    lead: 'Прозрачные правила прямого бронирования автомобилей с водителем на LankaWayfinder.tours и разграничение ответственности с внешними партнерами.',
    lastUpdatedLabel:
      'Действует с: ноябрь 2026 г. • Торговое наименование: LankaWayfinder.tours • Страна регистрации/деятельности: Демократическая Социалистическая Республика Шри-Ланка',
    summaryTitle: 'Главные условия кратко',
    summaryBody:
      'Прямое бронирование на LankaWayfinder.tours включает только автомобиль и водителя (без отелей, сафари и входных билетов). 100% предоплата в LKR через защищенный шлюз TLS/256-bit SSL Dialog Genie Business IPG. Для разовых трансферов: 100% возврат при отмене >= 24ч до подачи. Для многодневной аренды (3–14 дней): 100% возврат >= 72ч до Дня 1 и 50% возврат при отмене за 24–72ч (время Asia/Colombo UTC+05:30). Возвраты только на исходную карту за 5–7 рабочих дней (автоматический возврат IPG действует в течение 60 дней после оплаты).',
    s1Title: '1. Объем услуг и стороны договора',
    s1Cards: [
      {
        title: 'Прямой заказ авто с водителем и трансферов (Только авто + водитель)',
        body: 'LankaWayfinder.tours организует индивидуальные трансферы и частную аренду авто с водителем на 3–14 дней по Шри-Ланке. В стоимость входят застрахованный автомобиль с кондиционером и англоговорящий водитель. Проживание туристов в отелях, питание, аренда сафари-джипов 4x4, ж/д билеты, входные билеты и чаевые в стоимость не входят.',
      },
      {
        title: 'Независимые партнерские сервисы (GetYourGuide и Trip.com)',
        body: 'Ссылки на сафари, билеты на поезд Канди–Элла, экскурсии (GetYourGuide Partner ID: QOSQVIQ) и отели (Trip.com Alliance ID: 11096275) ведут на внешние платформы. Бронирование на этих ресурсах регулируется исключительно правилами, оплатой и политикой возвратов GetYourGuide или Trip.com.',
      },
    ],
    s2Title: '2. Зоны трансферов, лимит пробега и фиксированные тарифы',
    s2Bullets: [
      {
        label: 'Трансферы из/в аэропорт (правило 35 км вокруг CMB):',
        body: 'Разовый онлайн-трансфер должен начинаться или заканчиваться в радиусе 35 км от международного аэропорта Бандаранаике (CMB / Катунаяке / Негомбо / Коломбо). Поездки полностью за пределами зоны 35 км оформляются как аренда на несколько дней или по согласованию через WhatsApp (+94 77 405 2202).',
      },
      {
        label: 'Аренда на несколько дней (3–14 подряд, 110 км/день суммарно, предзаказ за 24ч и базовая зона):',
        body: 'Суточные тарифы (Economy Compact $60/день, Comfort Hybrid Sedan $80/день, Executive KDH Mini-Van $115/день, Grand High-Roof Van $130/день) действуют на последовательные дни и включают суммарный лимит 110 км/день за тур (0% бесплатный буфер, точный лимит по одометру от подачи до высадки; от 330 км за 3 дня до 1 540 км за 14 дней). Онлайн-оплата доступна до 12 месяцев вперед, требует минимум 24ч до Дня 1, <= 250 км/день в среднем и старт/финиш в пределах 160 км по дорогам от Катунаяке (макс. 180 км суммарно; маршруты в одну сторону 121–160 км, такие как Галле или Сигирия, от 5 дней).',
      },
      {
        label: 'Сверхлимитный пробег, точный контроль одометра и незапланированные дальние высадки:',
        body: 'Если подтвержденный дорожный маршрут (включая возврат к точке Дня 1) превышает «дни × 110 км», дополнительные километры заранее включены в цену ($0.35/км Compact, $0.40/км Sedan, $0.50/км Mini-Van, $0.55/км Grand Van). Предоплаченный километраж — точный лимит по фото одометра в День 1 и в финальный день (0% буфер); перепробег или несогласованная высадка далее 160 км от Катунаяке оплачиваются по тому же тарифу (включая обратный перегон в Катунаяке).',
      },
      {
        label: 'Что включено, 12-часовая смена водителя и запрет на навязанный шопинг:',
        body: 'В цену входят авто с кондиционером, лицензированный водитель SLTDA, топливо в пределах предоплаченного лимита, питание и ночлег водителя, платные трассы, парковка и до 12 часов работы в сутки (сверхурочно $5/ч или LKR 1 500/ч с учетом отдыха). Контакты водителя и фото авто направляются минимум за 24ч до старта. Навязанные магазины строго запрещены.',
      },
    ],
    s3Title: '3. 100% онлайн-предоплата, шифрование TLS и расчет в LKR',
    s3Cards: [
      {
        title: 'Оплата через защищенный шлюз TLS / 256-Bit SSL Dialog Genie Business IPG',
        body: 'Все онлайн-заказы авто требуют 100% предоплаты через официальный шлюз Dialog Genie Business IPG (Dialog Finance PLC, Шри-Ланка) с шифрованием TLS / 256-bit SSL в PCI-сертифицированной среде. LankaWayfinder.tours не хранит данные банковских карт и CVV и не взимает дополнительных комиссий MDR с карты.',
      },
      {
        title: 'Расчет в USD, точное списание и возврат в LKR',
        body: 'Тарифы отображаются в USD, а списание происходит в рупиях Шри-Ланки (LKR) по актуальному справочному курсу ЕЦБ/Frankfurter в момент оплаты. Возврат всегда производится в точно списанной сумме в LKR. Счет и ваучер (/booking-confirmation/) формируются сразу после оплаты.',
      },
    ],
    s4Title: '4. Раздельные правила отмены и возврат средств через Dialog Genie IPG',
    s4Cards: [
      {
        title: 'Разовые трансферы (≥ 24ч) vs Многодневная аренда (≥ 72ч / 24–72ч)',
        body: 'По времени Шри-Ланки (Asia/Colombo UTC+05:30): трансферы, отмененные >= 24ч до подачи, получают 100% возврат (< 24ч без возврата; бесплатный перенос при задержке рейса с уведомлением). Многодневные туры (3–14 дней) при отмене >= 72ч до Дня 1 получают 100% возврат; при отмене за 24–72ч до Дня 1 — частичный возврат 50% (или 100% депозит на перенос дат в течение 12 мес.); при отмене < 24ч или досрочном прекращении тура клиентом неиспользованные дни не возвращаются.',
      },
      {
        title: 'Срок 5–7 рабочих дней, лимит 60 дней и запрет возврата наличными',
        body: 'По правилам Dialog Genie IPG возвраты перечисляются строго на исходную карту/счет оплаты — возврат наличными запрещен. Зачисление занимает 5–7 рабочих дней в зависимости от банка-эмитента. Автоматический возврат по карте через IPG доступен для платежей за последние 60 дней; платежи старше 60 дней урегулируются вручную через Dialog Finance или банковский перевод.',
      },
    ],
    s5Title: '5. Ожидание, неявка (No-Show), вместимость и правила в пути',
    s5Bullets: [
      {
        label: 'Бесплатное ожидание (90 мин в CMB / 30 мин в отеле) и No-Show:',
        body: 'Встреча в аэропорту CMB включает 90 минут бесплатного ожидания с момента фактической посадки рейса; ожидание у отеля или ж/д станции — 30 минут от назначенного времени. Неявка без связи с диспетчерской (+94 77 405 2202) признается No-Show без возврата оплаты.',
      },
      {
        label: 'Ограничения по пассажирам, багажу и детским креслам:',
        body: 'Economy Compact (1–2 чел., 2 средних сумки), Comfort Hybrid Sedan (1–3 чел., 3 чемодана), Executive KDH Mini-Van (1–6 чел., 6 чемоданов), Grand High-Roof Van (1–9 чел., 10 чемоданов). Детские кресла и крупногабаритный багаж необходимо указывать заранее.',
      },
      {
        label: 'Точные данные подачи и связь:',
        body: 'Пассажир обязан указать верный номер рейса, отель, e-mail и рабочий номер WhatsApp/телефона.',
      },
      {
        label: 'Безопасность и запрет курения:',
        body: 'Курение и вейпинг в салоне запрещены. Пассажиры обязаны пристегиваться ремнями и соблюдать ПДД Шри-Ланки.',
      },
    ],
    s6Title: '6. Гарантия замены авто, форс-мажор и ответственность',
    s6Body1:
      'Гарантия замены при поломке: при технической неисправности мы оперативно направим аналогичный или более высокий класс авто без доплаты либо вернем 100% за неоказанные дни/поездку. Расчетное время в пути зависит от погоды, горных дорог и трафика.',
    s6Body2:
      'Совокупная ответственность LankaWayfinder.tours по прямому заказу ограничена фактически уплаченной за бронирование суммой. Мы не отвечаем за опоздание на рейсы, отели или услуги третьих лиц (GetYourGuide / Trip.com), с сохранением обязательных прав потребителей.',
    s7Title: '7. Реквизиты деятельности, право и контакты',
    s7Body1:
      'Торговое имя: LankaWayfinder.tours • Юрисдикция/место деятельности: Демократическая Социалистическая Республика Шри-Ланка (диспетчерская Коломбо/Катунаяке) • E-mail: lankawayfinder@gmail.com • 24/7 WhatsApp/тел.: +94 77 405 2202. Применимое право: Шри-Ланка.',
    s7ContactLead:
      'Вопросы по счетам, возвратам старше 60 дней или этим Условиям? Пишите на lankawayfinder@gmail.com, в WhatsApp +94 77 405 2202 или откройте нашу страницу',
    privacyCrossLinkPrefix: 'Связанные документы:',
    privacyCrossLinkLabel: 'Политика конфиденциальности',
    disclosureCrossLinkLabel: 'Партнерское раскрытие',
  },

  it: {
    title: 'Termini e Condizioni | LankaWayfinder.tours',
    desc: 'Condizioni ufficiali LankaWayfinder.tours: solo auto + autista, cancellazione 24h transfer / 72h+50% tour, sicurezza TLS Dialog Genie IPG, rimborsi in 5–7 giorni lavorativi ed entro 60 giorni.',
    heading: 'Termini e Condizioni',
    lead: 'Condizioni chiare per la prenotazione diretta di trasferimenti privati e tour con autista su LankaWayfinder.tours, e separazione dai servizi partner di terze parti.',
    lastUpdatedLabel:
      'Data di efficacia: Novembre 2026 • Nome commerciale: LankaWayfinder.tours • Paese di domicilio: Repubblica Democratica Socialista dello Sri Lanka',
    summaryTitle: 'In sintesi',
    summaryBody:
      'Le prenotazioni dirette su LankaWayfinder.tours includono solo Veicolo + Autista con licenza (mai hotel, safari o biglietti). Pagamento anticipato al 100% in LKR tramite Dialog Genie Business IPG cifrato TLS/256-bit SSL. Transfer Punto-a-Punto: rimborso 100% fino a 24h prima del ritiro. Tour Plurigiornalieri (3–14gg): rimborso 100% >= 72h prima del Giorno 1 e 50% tra 24h–72h (Asia/Colombo UTC+05:30). Rimborsi esclusivamente sul metodo di pagamento originale in 5–7 giorni lavorativi (storni automatici su carta entro 60 giorni dal pagamento).',
    s1Title: '1. Ambito del servizio e parti contraenti',
    s1Cards: [
      {
        title: 'Noleggio privato con autista e trasferimenti (Solo Auto + Autista)',
        body: 'LankaWayfinder.tours coordina trasferimenti privati punto a punto e noleggi con autista da 3 a 14 giorni in Sri Lanka. La quota copre il veicolo climatizzato assicurato e l’autista anglofono autorizzato per l’itinerario confermato. Non include hotel, pasti dei passeggeri, jeep 4x4 da safari, biglietti ferroviari, ingressi ai siti o mance.',
      },
      {
        title: 'Prenotazioni su piattaforme partner (GetYourGuide e Trip.com)',
        body: 'I collegamenti a safari, treni panoramici Kandy–Ella, escursioni (GetYourGuide Partner ID: QOSQVIQ) e hotel (Trip.com Alliance ID: 11096275) indirizzano verso piattaforme terze. I contratti conclusi su tali siti sono disciplinati esclusivamente dai rispettivi termini di GetYourGuide o Trip.com.',
      },
    ],
    s2Title: '2. Zone di trasferimento, chilometraggio e tariffe fisse',
    s2Bullets: [
      {
        label: 'Trasferimenti Punto a Punto (Regola 35 km da CMB):',
        body: 'I trasferimenti singoli online devono avere origine o destinazione entro 35 km dall’Aeroporto Internazionale Bandaranaike (CMB / Katunayake / Negombo / Colombo). Tratte esterne a tale raggio richiedono il Noleggio Plurigiornaliero o conferma WhatsApp (+94 77 405 2202).',
      },
      {
        label: 'Itinerari Plurigiornalieri (3–14 giorni consecutivi, 110 km/giorno cumulativi, preavviso 24h e zona base):',
        body: 'Le tariffe giornaliere (Economy Compact 60 $/gg, Comfort Hybrid Sedan 80 $/gg, Executive KDH Mini-Van 115 $/gg, Grand High-Roof Van 130 $/gg) valgono su giorni consecutivi e includono 110 km/giorno cumulativi sull’intero tour (0% margine, limite esatto al contachilometri; da 330 km per 3 giorni a 1.540 km per 14 giorni). La prenotazione online diretta copre fino a 12 mesi di anticipo, richiede almeno 24h di preavviso prima del Giorno 1, media <= 250 km/giorno e partenza/arrivo entro 160 km stradali da Katunayake (max 180 km combinati; tratte sola andata 121–160 km come Galle o Sigiriya da 5 giorni).',
      },
      {
        label: 'Chilometri extra, contachilometri esatto e riconsegne lontane non prenotate:',
        body: 'Se l’itinerario verificato (incluso l’eventuale rientro al punto del Giorno 1) supera giorni × 110 km, i km aggiuntivi sono calcolati in anticipo (0,35 $/km Compact, 0,40 $/km Sedan, 0,50 $/km Mini-Van, 0,55 $/km Grand Van) nella tariffa fissa. Il chilometraggio prepagato è il limite esatto verificato con foto del contachilometri al Giorno 1 e al termine (0% margine); eventuali eccedenze o drop-off non prenotati >160 km da Katunayake sono addebitati alla stessa tariffa/km (incluso rientro a Katunayake).',
      },
      {
        label: 'Cosa è incluso, turno massimo 12h/giorno e divieto di deviazioni commerciali:',
        body: 'La tariffa comprende veicolo A/C, autista certificato SLTDA, carburante fino al limite prepagato, vitto/alloggio dell’autista, pedaggi autostradali, parcheggi e fino a 12 ore di servizio/giorno (straordinario 5 $/ora o 1.500 LKR/ora nel rispetto del riposo). Nome autista, WhatsApp e foto veicolo inviati almeno 24h prima della partenza. Vietate soste commerciali forzate.',
      },
    ],
    s3Title: '3. Pagamento anticipato 100%, sicurezza TLS e cambio LKR',
    s3Cards: [
      {
        title: 'Gateway cifrato TLS / 256-Bit SSL Dialog Genie Business IPG',
        body: 'Tutte le prenotazioni richiedono prepagamento al 100% su Dialog Genie Business IPG (Dialog Finance PLC, Sri Lanka) tramite crittografia TLS/256-bit SSL su ambiente ospitato conforme PCI. Non raccogliamo né conserviamo numeri di carta o CVV né applichiamo supplementi MDR.',
      },
      {
        title: 'Preventivi USD, addebito e rimborso esatto in LKR',
        body: 'Le tariffe sono espresse in USD e addebitate in LKR al tasso BCE/Frankfurter bloccato al pagamento. Eventuali rimborsi restituiscono esattamente l’importo in LKR incassato. Ricevuta e voucher (/booking-confirmation/) vengono generati a pagamento confermato.',
      },
    ],
    s4Title: '4. Regole di cancellazione differenziate e rimborsi IPG',
    s4Cards: [
      {
        title: 'Transfer (≥ 24h) vs Tour Plurigiornalieri (≥ 72h / 24–72h)',
        body: 'Fuso orario Asia/Colombo (UTC+05:30): Transfer punto-a-punto cancellati >= 24h prima = rimborso 100% (< 24h non rimborsabile; adeguamento gratuito per ritardi aerei comunicati). Tour Plurigiornalieri (3–14gg) cancellati >= 72h prima del Giorno 1 = rimborso 100%; tra 24h e 72h = rimborso parziale 50% (o credito 100% valido 12 mesi); < 24h o interruzione anticipata da parte del cliente non rimborsabili.',
      },
      {
        title: 'Tempi 5–7 giorni lavorativi, finestra 60 giorni & divieto di contanti',
        body: 'Secondo le regole Dialog Genie IPG, i rimborsi avvengono solo sulla carta o sul conto originale (vietati rimborsi in contanti) entro 5–7 giorni lavorativi in base alla banca emittente. Gli storni IPG automatici valgono entro 60 giorni dal pagamento; oltre i 60 giorni il rimborso viene gestito manualmente con Dialog Finance o bonifico.',
      },
    ],
    s5Title: '5. Attesa gratuita, No-Show, capacità e condotta',
    s5Bullets: [
      {
        label: 'Attesa gratuita (90 min CMB / 30 min Hotel) & No-Show:',
        body: 'Gli arrivi all’aeroporto CMB includono 90 minuti di attesa gratuita dall’atterraggio effettivo del volo; ritiri in hotel/stazione includono 30 minuti. L’assenza oltre tali limiti senza avvisare il Dispatch (+94 77 405 2202) è considerata No-Show non rimborsabile.',
      },
      {
        label: 'Limiti di passeggeri, bagagli e seggiolini:',
        body: 'Economy Compact (1–2 pax, 2 bagagli medi), Comfort Hybrid Sedan (1–3 pax, 3 valigie), Executive KDH Mini-Van (1–6 pax, 6 valigie), Grand High-Roof Van (1–9 pax, 10 valigie). Seggiolini e bagagli ingombranti vanno dichiarati in prenotazione.',
      },
      {
        label: 'Dati di ritiro accurati e reperibilità:',
        body: 'Il viaggiatore deve indicare numero di volo corretto, indirizzo hotel, e-mail valida e un recapito WhatsApp attivo.',
      },
      {
        label: 'Sicurezza e divieto di fumo:',
        body: 'È vietato fumare o svapare a bordo. È obbligatorio indossare le cinture e rispettare il codice stradale dello Sri Lanka.',
      },
    ],
    s6Title: '6. Garanzia veicolo sostitutivo, forza maggiore e responsabilità',
    s6Body1:
      'In caso di guasto meccanico, LankaWayfinder.tours invia tempestivamente un veicolo equivalente o superiore senza costi aggiuntivi oppure rimborsa al 100% i giorni/trasferimenti non usufruiti. I tempi di guida dipendono da meteo, strade montane e traffico.',
    s6Body2:
      'La responsabilità complessiva di LankaWayfinder.tours è limitata all’importo versato per la prenotazione diretta. Non rispondiamo di voli persi, notti in hotel o servizi di terzi (GetYourGuide / Trip.com), fatti salvi i diritti inderogabili di legge.',
    s7Title: '7. Identità commerciale, legge applicabile e contatti',
    s7Body1:
      'Nome commerciale: LankaWayfinder.tours • Paese di domicilio: Repubblica Democratica Socialista dello Sri Lanka (Dispatch Colombo/Katunayake) • E-mail: lankawayfinder@gmail.com • Tel/WhatsApp 24/7: +94 77 405 2202. Legge applicabile: Sri Lanka.',
    s7ContactLead:
      'Domande su fatture, rimborsi oltre 60 giorni o termini contrattuali? Scrivi a lankawayfinder@gmail.com, su WhatsApp +94 77 405 2202 o visita la pagina',
    privacyCrossLinkPrefix: 'Documenti correlati:',
    privacyCrossLinkLabel: 'Informativa sulla Privacy',
    disclosureCrossLinkLabel: 'Divulgazione affiliati',
  },

  es: {
    title: 'Términos y Condiciones | LankaWayfinder.tours',
    desc: 'Condiciones oficiales LankaWayfinder.tours: solo vehículo + chófer, cancelación 24h traslados / 72h+50% multidía, seguridad TLS Dialog Genie IPG, reembolso en 5–7 días hábiles y regla de 60 días.',
    heading: 'Términos y Condiciones',
    lead: 'Condiciones claras que rigen las reservas directas de vehículos privados con chófer en LankaWayfinder.tours y nuestra separación frente a socios afiliados.',
    lastUpdatedLabel:
      'Fecha de entrada en vigor: Noviembre de 2026 • Nombre comercial: LankaWayfinder.tours • País de domicilio: República Democrática Socialista de Sri Lanka',
    summaryTitle: 'Resumen rápido',
    summaryBody:
      'Las reservas directas en LankaWayfinder.tours cubren estrictamente Vehículo + Chófer con licencia (nunca hoteles, safaris ni entradas). Pago 100% anticipado en LKR mediante Dialog Genie Business IPG cifrado con TLS/256-bit SSL. Traslados Punto a Punto: reembolso 100% hasta 24h antes de la recogida. Circuitos Multidía (3–14d): reembolso 100% >= 72h antes del Día 1 y 50% entre 24h–72h (Asia/Colombo UTC+05:30). Reembolsos únicamente al método de pago original en 5–7 días hábiles (la reversión automática por tarjeta aplica dentro de 60 días desde el pago).',
    s1Title: '1. Alcance del servicio y partes contratantes',
    s1Cards: [
      {
        title: 'Traslados y alquiler privado con chófer (Solo Vehículo + Chófer)',
        body: 'LankaWayfinder.tours coordina traslados privados punto a punto y alquileres privados con chófer de 3 a 14 días en Sri Lanka. Su tarifa cubre el vehículo climatizado asegurado y un chófer autorizado de habla inglesa para la ruta reservada. No incluye hoteles, comidas del viajero, jeeps 4x4 de safari, billetes de tren, entradas ni propinas.',
      },
      {
        title: 'Plataformas de socios terceros (GetYourGuide y Trip.com)',
        body: 'Los enlaces a safaris, tren panorámico Kandy–Ella, excursiones (GetYourGuide Partner ID: QOSQVIQ) y hoteles (Trip.com Alliance ID: 11096275) redirigen a plataformas externas. Cualquier reserva realizada allí se rige exclusivamente por las condiciones de GetYourGuide o Trip.com.',
      },
    ],
    s2Title: '2. Zonas de traslado, kilometraje incluido y precios fijos',
    s2Bullets: [
      {
        label: 'Traslados Punto a Punto (Regla de 35 km desde CMB):',
        body: 'Los traslados individuales online deben comenzar o terminar en un radio de 35 km desde el Aeropuerto Internacional Bandaranaike (CMB / Katunayake / Negombo / Colombo). Las rutas íntegramente fuera de este radio requieren alquiler multidía o coordinación vía WhatsApp (+94 77 405 2202).',
      },
      {
        label: 'Alquiler Multidía (3–14 días consecutivos, 110 km/día acumulados, preaviso 24h y zona base):',
        body: 'Nuestras tarifas diarias (Economy Compact 60 $/día, Comfort Hybrid Sedan 80 $/día, Executive KDH Mini-Van 115 $/día, Grand High-Roof Van 130 $/día) aplican en días consecutivos e incluyen 110 km diarios acumulados durante todo el circuito (0% de margen, límite exacto de odómetro; desde 330 km en 3 días hasta 1.540 km en 14 días). La reserva online directa cubre hasta 12 meses de antelación, exige al menos 24h antes del Día 1, promedio <= 250 km/día y salida/llegada a <= 160 km por carretera desde Katunayake (máx. 180 km combinados; trayectos solo ida de 121–160 km como Galle o Sigiriya requieren >= 5 días).',
      },
      {
        label: 'Kilómetros adicionales, odómetro exacto y devoluciones lejanas no reservadas:',
        body: 'Si su itinerario verificado (incluido el regreso opcional al punto del Día 1) supera días × 110 km, el exceso se calcula por adelantado (0,35 $/km Compact, 0,40 $/km Sedan, 0,50 $/km Mini-Van, 0,55 $/km Grand Van) en su tarifa fija. El kilometraje prepagado es el límite exacto verificado por foto del odómetro el Día 1 y el último día (0% de margen); cualquier exceso o fin no reservado >160 km de Katunayake se factura a la misma tarifa/km (incluyendo retorno a Katunayake).',
      },
      {
        label: 'Qué incluye la tarifa, jornada máxima de 12h/día y prohibición de desvíos comerciales:',
        body: 'La tarifa fija cubre vehículo A/C, chófer certificado SLTDA, combustible hasta el límite prepagado, dietas y alojamiento del conductor, peajes (Expressways), aparcamiento y hasta 12 horas de servicio/día (hora extra 5 $/h o 1.500 LKR/h sujeto a descanso). Nombre del chófer, WhatsApp y foto del vehículo se envían al menos 24h antes de la salida. Quedan prohibidas las paradas comerciales forzadas.',
      },
    ],
    s3Title: '3. Pago anticipado 100%, seguridad TLS y cobro en LKR',
    s3Cards: [
      {
        title: 'Pasarela cifrada TLS / 256-Bit SSL Dialog Genie Business IPG',
        body: 'Todas las reservas exigen prepago del 100% mediante Dialog Genie Business IPG (Dialog Finance PLC, Sri Lanka), con cifrado TLS / 256-bit SSL en portal alojado conforme a PCI. LankaWayfinder.tours nunca recopila ni guarda números de tarjeta ni códigos CVV ni aplica recargos MDR.',
      },
      {
        title: 'Presupuesto en USD, cobro y reembolso exacto en LKR',
        body: 'Las tarifas se calculan en USD y se liquidan en LKR al tipo BCE/Frankfurter vigente al iniciar el pago. Los reembolsos devuelven el importe exacto cobrado en LKR. Al confirmarse el cobro recibirá factura y bono (/booking-confirmation/).',
      },
    ],
    s4Title: '4. Cancelación diferenciada y reembolsos Dialog Genie IPG',
    s4Cards: [
      {
        title: 'Traslados (≥ 24h) vs Circuitos Multidía (≥ 72h / 24–72h)',
        body: 'Hora local Asia/Colombo (UTC+05:30): Traslados Punto a Punto cancelados >= 24h antes = reembolso 100% (< 24h no reembolsable; ajuste gratuito si notifica retraso de vuelo). Circuitos Multidía (3–14d) cancelados >= 72h antes del Día 1 = reembolso 100%; entre 24h y 72h = reembolso parcial del 50% (o crédito 100% durante 12 meses); < 24h o finalización anticipada por el viajero no son reembolsables.',
      },
      {
        title: 'Plazo 5–7 días hábiles, límite IPG 60 días y prohibición de efectivo',
        body: 'Conforme a Dialog Genie IPG, los reembolsos vuelven únicamente a la tarjeta o cuenta original (estrictamente sin reembolsos en efectivo) en un plazo de 5–7 días hábiles según el banco emisor. La reversión automática por tarjeta aplica dentro de los 60 días posteriores al pago; pagos de hace > 60 días se liquidan manualmente con Dialog Finance o transferencia.',
      },
    ],
    s5Title: '5. Tiempos de espera, No-Show, capacidad y normas',
    s5Bullets: [
      {
        label: 'Espera gratuita (90 min CMB / 30 min Hotel) y No-Show:',
        body: 'Las llegadas al aeropuerto CMB incluyen 90 minutos de espera gratuita desde el aterrizaje real del vuelo; recogidas en hotel o estación incluyen 30 minutos. No presentarse dentro de ese margen sin avisar a Dispatch (+94 77 405 2202) constituye No-Show no reembolsable.',
      },
      {
        label: 'Capacidad de pasajeros, equipaje y sillas infantiles:',
        body: 'Economy Compact (1–2 pax, 2 maletas medianas), Comfort Hybrid Sedan (1–3 pax, 3 maletas), Executive KDH Mini-Van (1–6 pax, 6 maletas), Grand High-Roof Van (1–9 pax, 10 maletas). Sillas infantiles y bultos especiales deben declararse al reservar.',
      },
      {
        label: 'Datos exactos de recogida y contacto:',
        body: 'El cliente debe facilitar datos precisos (vuelo, hotel, correo electrónico y WhatsApp operativo).',
      },
      {
        label: 'Seguridad y prohibición de fumar:',
        body: 'Está prohibido fumar o vapear dentro del vehículo. Es obligatorio usar cinturón y cumplir las normas viales de Sri Lanka.',
      },
    ],
    s6Title: '6. Garantía de vehículo de sustitución, fuerza mayor y responsabilidad',
    s6Body1:
      'Garantía ante avería mecánica: si surge un fallo técnico, LankaWayfinder.tours asignará rápidamente un vehículo equivalente o superior sin recargo, o reembolsará el 100% de los días/traslados no prestados. Los tiempos estimados dependen del clima, carreteras de montaña y tráfico.',
    s6Body2:
      'La responsabilidad máxima de LankaWayfinder.tours se limita al importe abonado por esa reserva directa. No somos responsables por vuelos perdidos, hoteles o servicios de terceros (GetYourGuide / Trip.com), sin menoscabo de los derechos irrenunciables del consumidor.',
    s7Title: '7. Identidad comercial, legislación aplicable y contacto',
    s7Body1:
      'Nombre comercial: LankaWayfinder.tours • País de domicilio: República Democrática Socialista de Sri Lanka (Operaciones Dispatch Colombo/Katunayake) • Correo: lankawayfinder@gmail.com • Teléfono / WhatsApp 24/7: +94 77 405 2202. Ley aplicable: Sri Lanka.',
    s7ContactLead:
      '¿Dudas sobre facturas, reembolsos de hace > 60 días o estos Términos? Escriba a lankawayfinder@gmail.com, por WhatsApp al +94 77 405 2202 o visite nuestra página de',
    privacyCrossLinkPrefix: 'Documentos legales relacionados:',
    privacyCrossLinkLabel: 'Política de Privacidad',
    disclosureCrossLinkLabel: 'Divulgación de afiliados',
  },
};
