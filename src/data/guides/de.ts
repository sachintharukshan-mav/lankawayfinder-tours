import type { LocalizedGuideOverride } from "../guidesTranslations";

/**
 * German (de) travel guide translations.
 * - Top 6 commercial guides have `isFullyTranslated: true` (100% native German body, tables, FAQs, tariffs & CTAs)
 *   and are indexable (`index, follow`) with reciprocal `hreflang` and sitemap inclusion.
 * - Remaining 9 guides include German hub card metadata (`isFullyTranslated: false`) so `/de/travel-guide/`
 *   displays cleanly in German while unfinished article pages stay strictly `noindex, follow`.
 */
export const deGuides: Record<string, LocalizedGuideOverride> = {
  "kandy-to-ella-train-sold-out": {
    isFullyTranslated: true,
    title: "Zug Kandy nach Ella ausverkauft (oder gesperrt)? 2026–27 Notfallplan & Gepäck-Trick",
    seoTitle: "Zug Kandy nach Ella ausverkauft? 2026–27 Lösung & Status",
    seoDescription:
      "Zug Kandy–Ella ausverkauft oder wegen Zyklon Ditwah gesperrt? Live-Status 1971, Strecke Nanu Oya–Ella, OTP-Hilfe und Gepäcktransport per Fahrer.",
    quickAnswer:
      "Direktzüge Kandy–Ella bleiben nach Zyklon Ditwah (Ende Nov. 2025) bis Ende 2026 unterbrochen; Colombo–Kandy soll Q1 2027 und die Gesamtstrecke nach Badulla Mitte 2027 wieder öffnen — prüfen Sie tagesaktuell über Hotline 1971. Der schönste Abschnitt Nanu Oya ↔ Ella ↔ Badulla FÄHRT jedoch: Fahren Sie Kandy → Nanu Oya im Privatwagen (~2,5–3 Std.) mit Gepäck im Kofferraum und genießen Sie die 2,5-stündige Hochlandbahn nur mit Tagesrucksack.",
    headline:
      "Ihr Praxis-Plan bei ausgebuchten Plätzen, fehlgeschlagenen Kreditkarten-OTP-Codes und Zyklon-Ditwah-Streckensperrungen — mit Straße-Schiene-Kombination und Gepäck-Transfer.",
    category: "Bergland & Zugreisen",
    readTime: "8 Min. Lesezeit",
    imageAlt:
      "Die steinerne Nine Arch Bridge schlängelt sich durch den grünen Dschungel nahe Ella auf Sri Lankas Hochlandbahn",
    summary:
      "Zwischen Streckenreparaturen nach Zyklon Ditwah und reservierten Sitzplätzen, die online binnen Minuten vergriffen sind, brauchen Individualreisende einen echten Plan B. So retten Sie Ihren Hochland-Zugtag.",
    verifiedProof: {
      sourceLabel: "Reddit r/SriLankaTravel & SLR-Hotline 1971",
      quote:
        "Selbst bei Buchung exakt 30 Tage vorab zum Verkaufsstart verschwinden die Plätze sofort an Großeinkäufer — und ausländische Kreditkarten laufen bei der 3D-Secure-SMS oft ins Timeout.",
      painPointSummary:
        "Reisende planen eine direkte Zugfahrt ab Kandy und stoßen unerwartet auf Ausverkauf, Zahlungsabbrüche oder Sperrungen nach Zyklon Ditwah.",
    },
    officialBaseline: [
      {
        label: "Streckenstatus Dez. 2026",
        value: "Nanu Oya ↔ Ella ↔ Badulla offen",
        detail: "Direktstrecke Kandy–Ella nach Zyklon Ditwah (Nov. 2025) gesperrt; Ziel Q1/Mitte 2027",
      },
      {
        label: "Offizielle SLR-Hotline",
        value: "Kurzwahl 1971 (tagesaktuell)",
        detail: "Vor Abfahrt zum Bahnhof immer den aktuellen Betrieb bestätigen",
      },
      {
        label: "Online-Vorverkauf",
        value: "30 Tage vorab (09:00–10:00 SLST)",
        detail: "Portal: seatreservation.railway.gov.lk (max. 5 Plätze, Reisepass nötig)",
      },
      {
        label: "Nanu Oya → Ella (reserv.)",
        value: "~1.200–2.500+ LKR (~3,60–7,50 $)",
        detail: "Ca. 3./2./1. Klasse; nach Streckenöffnung mögliche Tarifanpassungen prüfen",
      },
    ],
    keyTakeaways: [
      "Prüfen Sie vor Buchung ab Kandy den Status der Main Line: **Zyklon Ditwah (Ende Nov. 2025)** verursachte über 200 Schäden und unterbrach Direktzüge Kandy–Ella bis 2026, während **Nanu Oya ↔ Ella ↔ Badulla** in Betrieb bleibt.",
      "Loggen Sie sich exakt 30 Tage vorher vor **09:00–10:00 Uhr SLST** auf `seatreservation.railway.gov.lk` ein (aktuelle Berichte nennen 10:00 Uhr SLST) — Reisepassnummern bereithalten (max. 5 Plätze, ~5 % Kartengebühr) und Bank-Freigabe per **App statt Roaming-SMS** aktivieren.",
      "Nehmen Sie keine Hartschalenkoffer in den Zug: Mit dem **Gepäck-Sprung-Protokoll** transportiert Ihr Fahrer die Koffer sicher Kandy → Nanu Oya → Ella über die Straße, während Sie entspannt mit Tagesrucksack fahren.",
      "Sind auch Nanu Oya → Ella reservierte Plätze vergriffen, funktionieren unreservierte Tickets der 2./3. Klasse (~400–600 LKR am Schalter) oder der 25-Minuten-Hop **Ella ↔ Demodara** über die Nine Arch Bridge ohne Vorbuchung.",
    ],
    sections: [
      {
        id: "cyclone-ditwah-status",
        title: "Erster Check: Sperrung der Main Line 2026–27 (Zyklon Ditwah)",
        content: `Bevor Sie nach ausverkauften Tickets suchen, klären Sie, ob an Ihrem Reisedatum überhaupt Züge ab Kandy fahren. Nach **Zyklon Ditwah Ende November 2025** beschädigten Erdrutsche und Hangabgänge über 200 Stellen entlang Sri Lankas Main Line.

### Aktueller Stand der Wiederherstellung (wetterabhängig)

| Streckenabschnitt | Status Stand Dez. 2026 | Empfehlung für Ihre Planung |
| --- | --- | --- |
| Colombo → Kandy | Unterbrochen; Ziel Q1 2027 | Anreise per Straße über E04 Abschn. 2 / A1 |
| Kandy → Nanu Oya | 2026 gesperrt (Gesamtstrecke Badulla Ziel Mitte 2027) | Mit Gepäck im Auto (~2,5–3 Std.) bis Nanu Oya; dort zusteigen |
| Nanu Oya ↔ Ella ↔ Badulla | **In Betrieb (angepasster Fahrplan)** | Fahren Sie genau diesen schönsten 2,5-Stunden-Abschnitt |

Bestätigen Sie am Reisetag immer die aktuelle Lage über die Sri-Lanka-Railways-Hotline **1971** oder direkt am Bahnhof — starker Monsunregen kann kurzfristige Betriebspausen auslösen.`,
      },
      {
        id: "why-tickets-fail",
        title: "Warum reservierte Plätze sofort weg sind & wie Sie OTP-Abbrüche vermeiden",
        content: `Auf offenen Abschnitten startet die Sitzplatzreservierung exakt **30 Tage vor Abfahrt** auf [seatreservation.railway.gov.lk](https://seatreservation.railway.gov.lk) (vor **09:00–10:00 Uhr SLST** einloggen, da aktuelle Freigaben oft um 10:00 Uhr erfolgen). Zwei Hürden bremsen ausländische Reisende aus:

1. **Sofortige Kontingent-Abnahme:** Lokale Agenturen, Tour-Schalter und Warteschlangen am Bahnhof schöpfen begehrte Kontingente binnen Minuten aus.
2. **Kreditkarten- & OTP-Timeouts:** Roaming-SIM-Karten verschlucken oft 3D-Secure-SMS während des Bezahlvorgangs, sodass reservierte Plätze wieder freigegeben werden. Es gelten **maximal 5 Plätze pro Buchung**, Reisepassdaten sind Pflicht und Kartenzahlungen (Visa/Mastercard/Amex/Discover) enthalten ca. **5 % Zahlungsgebühr**.

**Schnelle Lösungen, bevor Sie aufgeben:**
- Stellen Sie 3D-Secure bei Ihrer Bank vorab von SMS auf **Banking-App / Push-Freigabe** um.
- Prüfen Sie **Teilstrecken** (z. B. Nanu Oya → Haputale, dann Haputale → Ella) statt einer durchgehenden Buchung.
- Nutzen Sie **vorab gesicherte Partner-Kontingente über GetYourGuide** mit kostenloser Stornierung bis 24 Stunden vorab, wenn das offizielle Portal ausverkauft ist.
- Sobald die Gesamtstrecke Kandy–Ella wieder komplett fährt, hilft der Einstieg eine Station früher in **Peradeniya Junction** für unreservierte Plätze — verlassen Sie sich darauf jedoch **nicht**, solange Kandy–Nanu Oya gesperrt bleibt.`,
      },
      {
        id: "rescue-ladder",
        title: "5-Stufen-Notfallplan bei Ausverkauf (von optimal bis schnell)",
        content: `| Priorität | Option | Ideal für | Wichtigster Kompromiss |
| --- | --- | --- | --- |
| 1 | Auto Kandy → Nanu Oya + reserviert **Nanu Oya → Ella** (~2,5 Std.) | Fast alle Reisenden 2026–27 | Deckt den spektakulärsten Hochlandteil ab; spart langsame Anfahrt |
| 2 | Lizenziertes **GetYourGuide-Kontingent** + Gepäcktransfer | Reisende ohne Erfolg im SLR-Portal | Höherer Preis als Direktkauf in LKR, dafür 24h kostenlose Stornierung |
| 3 | **Unreservierte 2./3. Klasse** Nanu Oya → Ella (~400–600 LKR) | Flexible Budget-Reisende mit Rucksack | Keine Sitzplatzgarantie; 45–60 Min. vorher am Bahnsteig sein |
| 4 | Kurztrip **Ella ↔ Demodara** (~25 Min. je Richtung) | Gäste, die bereits in Ella übernachten | Überquert die Nine Arch Bridge ohne halbtägigen Transfer |
| 5 | Komplette Privatfahrt über Nuwara Eliya, Devon & St. Clair's Falls | Familien, enge Zeitpläne, Regenpausen | Kein Zugerlebnis, aber entspannt von Tür zu Tür mit Gepäck |

*Buchungshinweis:* Eine einzelne Strecke Kandy → Nanu Oya oder Kandy → Ella liegt außerhalb der 35-km-CMB-Flughafenzone von LankaWayfinder — buchen Sie sie im Rahmen einer **3–14-tägigen Rundreise mit Fahrer** (60–130 $/Tag, 110 km/Tag gepoolt, 0 % Puffer) oder fragen Sie ein individuelles WhatsApp-Angebot (+94 77 405 2202) an.`,
      },
      {
        id: "the-luggage-leapfrog",
        title: "Das Gepäck-Sprung-Protokoll (stressfrei ohne Koffer im Zug)",
        content: `Sri Lankas Hochlandzüge haben keine Gepäckwagen. Die Gepäckablagen tragen weiche Rucksäcke, aber keine 20-kg-Hartschalenkoffer — und in vollen unreservierten Gängen werden Rollkoffer schnell zur Stolperfalle.

1. Ihr Chauffeur holt Sie samt allen Koffern im klimatisierten Fahrzeug an Ihrem Hotel in Kandy oder Nuwara Eliya ab.
2. Große Koffer, Laptops und Wertsachen bleiben **sicher verschlossen im Kofferraum** (der Fahrer bleibt beim Fahrzeug).
3. Sie werden am **Bahnhof Nanu Oya** abgesetzt (ca. 25 Min. vor Abfahrt; 45–60 Min. beim Kauf unreservierter Tickets) und nehmen nur Tagesrucksack, Wasser, leichte Jacke und Kamera mit.
4. Während Sie auf der **LINKEN Seite** des Waggons am Nebelwald von Pattipola vorbei und über die Nine Arch Bridge fahren, bringt Ihr Fahrer das Gepäck direkt auf der Straße nach Ella.
5. Ihr Fahrer empfängt Sie direkt am Ausgang des Bahnhofs Ella (30 Min. kostenlose Wartezeit inklusive) für die kurze Weiterfahrt zum Hotel — Details zu Klassen, Fahrplänen und Sitzseiten finden Sie im [Kompletten Zug-Guide](/travel-guide/kandy-to-ella-scenic-train-guide/).`,
      },
    ],
    affiliateCta: {
      title: "Nanu Oya / Kandy nach Ella: Zugfahrt & privater Gepäcktransfer",
      description:
        "Vorab gesicherte Panoramafahrt kombiniert mit privatem Gepäcktransport und Abholung in Kandy oder Nuwara Eliya. Kostenlose Stornierung bis 24 Stunden vor Abfahrt.",
      buttonText: "Zug-Kontingent bei GetYourGuide prüfen",
      badge: "Ausverkauf-Absicherung",
    },
    faqs: [
      {
        q: "Fährt der Direktzug Kandy nach Ella Ende 2026 überhaupt?",
        a: "Stand Dezember 2026 fahren wegen der Schäden durch Zyklon Ditwah (Ende Nov. 2025) keine Direktzüge Kandy–Ella. Colombo–Kandy soll Q1 2027 und die Gesamtstrecke nach Badulla Mitte 2027 wiedereröffnen (wetterabhängig). Der landschaftlich schönste Abschnitt Nanu Oya ↔ Ella ↔ Badulla ist jedoch in Betrieb — am Reisetag kurz über Hotline 1971 prüfen.",
      },
      {
        q: "Sollte ich überteuerte Tickets von Straßenhändlern vor dem Bahnhof kaufen?",
        a: "Finger weg von unlizenzierten Händlern mit PDF-Ausdrucken oder Fantasiepreisen. Sri Lanka Railways druckt Pass-/Ausweisdaten auf offizielle E-Tickets; abweichende Namen können bei der Kontrolle abgewiesen werden.",
      },
      {
        q: "Brauche ich den Gepäcktransfer auch, wenn ich nur einen Handgepäck-Rucksack habe?",
        a: "Mit einem kompakten 30–40-Liter-Rucksack können Sie Nanu Oya → Ella gut zu Fuß meistern. Der Gepäcktransfer lohnt sich vor allem für Familien, Paare mit Rollkoffern oder direkte Hotelwechsel zwischen Kandy und Ella am selben Tag.",
      },
      {
        q: "Wann öffnet die offizielle Sitzplatzreservierung von Sri Lanka Railways?",
        a: "Exakt 30 Tage im Voraus unter seatreservation.railway.gov.lk. Aktuelle Reisende berichten von Freigaben um 10:00 Uhr SLST (ältere Ratgeber nennen 09:00 Uhr) — loggen Sie sich vor 09:00 Uhr SLST ein und prüfen Sie um 10:00 Uhr erneut mit bereiten Passnummern.",
      },
    ],
  },

  "sri-lanka-driver-cost-calculator-without-scams": {
    isFullyTranslated: true,
    title: "Sri Lanka Privatfahrer Kosten 2026–27: Echte Tarife, Maut & Schutz vor Provisionsfallen",
    seoTitle: "Sri Lanka Fahrer Kosten 2026–27: 60–130 $/Tag im Check",
    seoDescription:
      "Echte Sri Lanka Fahrerpreise 2026–27 (60–130 $/Tag): Benzin 394 LKR/L, E01–E04 Maut, 110 km/Tag gepoolt (0 % Puffer) und Null-Provision-Regeln.",
    quickAnswer:
      "Verifizierte Festpreise für Auto & Fahrer in Sri Lanka 2026–27 liegen bei 60 $/Tag (Kompakt), 80 $/Tag (Hybrid-Limousine), 115 $/Tag (Executive KDH Mini-Van) und 130 $/Tag (Grand High-Roof Van) für 3–14 aufeinanderfolgende Tage. Enthalten sind 110 km/Tag gepoolt (0 % Puffer; exakter Tacho-Fotonachweis), Benzin, E01–E04 Autobahnmaut, Parkgebühren sowie Essen und Unterkunft des Fahrers — Angebote unter 50 $/Tag finanzieren sich über Gewürzgarten- und Juwelier-Provisionen.",
    headline:
      "Die echten Kalkulationszahlen hinter Chauffeur-Angeboten: Warum 40-$-Tarife bei 394 LKR/L Benzin nicht aufgehen, offizielle RDA-Maut und klare Kilometerregeln.",
    category: "Auto & Fahrer",
    readTime: "9 Min. Lesezeit",
    imageAlt:
      "Weiße klimatisierte Toyota Hybrid-Limousine mit privatem Fahrer auf einer von Bäumen gesäumten Straße in Sri Lanka",
    summary:
      "Bei 394 LKR/L Benzin (~1,18 $/L) deckt ein 40-$/Tag-Angebot kaum Kraftstoff und Verschleiß — Fahrer holen die Differenz über 30–50 % Provision in Gewürzgärten und Edelsteinläden herein. Hier prüfen Sie alle echten Kosten und Vertragsregeln.",
    verifiedProof: {
      sourceLabel: "Reddit r/SriLankaTravel & Ceypetco / RDA-Tarife",
      quote:
        "Fahrer mit verdächtig billigen Tagessätzen verdienen 30 % bis 50 % Provision in Gewürzgärten, Juweliergeschäften und Holzschnitzereien. Lehnt man diese Stopps ab, folgen oft überraschende Benzin- oder Mautforderungen.",
      painPointSummary:
        "Reisende wählen Lockpreise ohne Kilometer-, Maut- oder Unterkunftsprüfung — und zahlen am Ende durch Verkaufsstopps und Nachforderungen deutlich mehr.",
    },
    officialBaseline: [
      {
        label: "LankaWayfinder Tagessätze",
        value: "60 $ / 80 $ / 115 $ / 130 $",
        detail: "Kompakt / Limousine / KDH Mini-Van / High-Roof Van (nur Fahrzeug + Fahrer)",
      },
      {
        label: "Kilometer & Mehr-km-Tarif",
        value: "110 km/Tag • 0,35–0,55 $/km",
        detail: "Gepooltes exaktes Tacholimit (0 % Puffer); Foto an Tag 1 & Tourende",
      },
      {
        label: "Ceypetco Benzin 92 / Diesel",
        value: "394 / 397 LKR pro Liter",
        detail: "Stand 29. Nov. 2026 (~1,18–1,19 $/L bei ~333 LKR/USD)",
      },
      {
        label: "RDA-Autobahnmaut (Kat. 1)",
        value: "250–1.000 LKR",
        detail: "Gazette 17. Dez. 2025: E03 400, E04 Abschn. 2 250, E01 500–1.000 LKR",
      },
    ],
    keyTakeaways: [
      "Bei den Ceypetco-Preisen von Nov. 2026 (Benzin 92: **394 LKR/L**, Auto-Diesel: **397 LKR/L**; 2026 schwankte Benzin zwischen 292 und 434 LKR/L) kosten 110 km/Tag Sprit plus Leasing und Wartung bereits 25–40 $+ vor Fahrerlohn — jedes Angebot unter 50 $/Tag setzt auf Verkaufsprovisionen.",
      "Prüfen Sie immer, ob Kilometer **gepoolt** über die gesamte Tour oder streng täglich begrenzt sind. LankaWayfinder poolt **110 km/Tag** (z. B. 770 km bei 7 Tagen) mit exaktem Tacho-Foto an Tag 1 und am Ende — **0 % versteckter Puffer**.",
      "Prüfen Sie Basiszone und Mindesttage vor Buchung: Der Online-Sofort-Checkout deckt Start/Ziel innerhalb von **160 Straßen-km** rund um Katunayake/CMB ab (max. 180 km kombiniert); Einweg-Endpunkte in 121–160 km Entfernung (z. B. Galle, Sigiriya) erfordern **mind. 5 Tourtage**.",
      "In All-inclusive-Festpreisverträgen sind E01–E04 Autobahnmaut, Parkgebühren sowie Essen und Übernachtung des Fahrers bereits enthalten — Trinkgeld bleibt freiwillig. Mehr zu Umgangsformen unterwegs lesen Sie im [Chauffeur-Knigge](/travel-guide/sri-lanka-chauffeur-etiquette-fares/).",
    ],
    sections: [
      {
        id: "the-4-tier-pricing-matrix",
        title: "Flottentarife 2026–27, Mehr-km-Preise & Kapazitäten (nur Fahrzeug + Fahrer)",
        content: `LankaWayfinder bietet **ausschließlich Fahrzeug + lizenzierten Fahrer** — niemals gebündelte Hotels, Safaris oder Eintrittstickets, sodass Sie 100 % frei entscheiden, wo Sie übernachten.

| Fahrzeugklasse | Typische Modelle | Kapazität | Tagessatz (110 km/Tag) | Mehr-km (0 % Puffer) | 5 / 7 / 10 Tage |
| --- | --- | --- | --- | --- | --- |
| **Economy Compact** | Suzuki WagonR / Axia | 1–2 Pers., 2 Koffer | **60 $/Tag** | 0,35 $/km | 300 $ / 420 $ / 600 $ |
| **Comfort Hybrid Sedan** | Toyota Prius / Axio / Grace | 1–3 Pers., 2–3 Koffer | **80 $/Tag** | 0,40 $/km | 400 $ / 560 $ / 800 $ |
| **Executive KDH Mini-Van** | Toyota KDH Flat-Roof / Noah | 4–6 Pers., 6 Koffer | **115 $/Tag** | 0,50 $/km | 575 $ / 805 $ / 1.150 $ |
| **Grand High-Roof Van** | Toyota KDH Commuter | 6–9 Pers., 8–10 Koffer | **130 $/Tag** | 0,55 $/km | 650 $ / 910 $ / 1.300 $ |

**So funktionieren Mehrkilometer:** Ihr vorausbezahltes Kontingent (\`Tourtage × 110 km\` oder Ihre längere vorab geplante Route) ist das exakte Tacholimit von Abholung bis Endabgabe — es gibt **keinen versteckten Gratis-Puffer**. Beide Seiten fotografieren den Kilometerstand an Tag 1 und am Tourende; jeder Mehrkilometer wird transparent zum obigen Satz abgerechnet. Ungebuchte Routenänderungen mit Ende **über 160 km** ab Katunayake erfordern eine Freigabe der Disposition und berechnen neben Mehrkilometern auch die Rückführungsstrecke nach Katunayake.`,
      },
      {
        id: "the-cheap-quote-trap",
        title: "Warum 40-$/Tag-Angebote rechnerisch nicht aufgehen (Sprit + Provision)",
        content: `Sri Lankas Tankstellenpreise ändern sich monatlich. Stand **29. November 2026** (Ceypetco) kostet **Benzin 92 genau 394 LKR/L (~1,18 $/L)** und **Auto-Diesel 397 LKR/L (~1,19 $/L)**, nach Schwankungen zwischen 292 und 434 LKR/L im Jahresverlauf 2026.

Bei einer Limousine mit ca. 13 km/L Verbrauch im Bergland und Stadtverkehr verschlingen 110 km/Tag (~8,5 L ≈ **~10 $/Tag** allein für Kraftstoff — deutlich mehr an 200-km-Etappen) plus gewerbliche Versicherung, Leasing, Reifen, Maut, Parken und Fahrerlohn jede Marge bei 40 $/Tag. Billiganbieter schließen die Lücke über:
- **Gewürzgärten in Matale:** Häufig 30–50 % Provision auf Kräuteröle und Gewürze zu stark überhöhten Preisen.
- **Edelstein-Showrooms in Kandy & Ratnapura:** Verkaufsorientierte Präsentationen für Saphire und Schmuck.
- **Batik-, Tee- und Holzschnitz-Zentren:** „Kostenlose Führungen“, die gezielt in aggressive Verkaufsräume führen.

LankaWayfinder-Chauffeure unterschreiben eine verbindliche **Null-Zwangsstopp-Charta** — lehnen Sie einen Laden ab, fahren Sie ohne Diskussion weiter.`,
      },
      {
        id: "expressway-tolls-and-policy",
        title: "Offizielle RDA-Autobahnmaut (Gazette Dez. 2025) & Buchungsbedingungen",
        content: `Alle seriösen Festpreise enthalten sämtliche **Kategorie-1-Mautgebühren (Pkw/Van)** auf Sri Lankas vier Expressways:

| Autobahnabschnitt | Offizielle Maut (LKR) | Ca. USD (~333 LKR) |
| --- | --- | --- |
| **E03** Katunayake (CMB) ↔ Peliyagoda | 400 LKR | ~1,20 $ |
| **E01** Katunayake ↔ Kottawa | 400 LKR | ~1,20 $ |
| **E01** Kottawa ↔ Pinnaduwa (Galle) | 500 LKR | ~1,50 $ |
| **E01** Kottawa ↔ Godagama (Matara) | 650–700 LKR | ~1,95–2,10 $ |
| **E01** Katunayake ↔ Pinnaduwa / Godagama | 800 / 900 LKR | ~2,40 $ / ~2,70 $ |
| **E01** Kottawa ↔ Hambantota | 1.000 LKR | ~3,00 $ |
| **E04 Abschn. 2** Mirigama ↔ Kurunegala | 250 LKR | ~0,75 $ |

*Hinweis:* E04 Abschnitt 1 (Kadawatha–Mirigama, 37 km) befindet sich weiter im Bau (~53 % fertig, Ziel April–Mai 2028).

### Vertrags-Checkliste (Direktbuchung bei LankaWayfinder)
- **Zusammenhängende Tage & Vorlauf:** Mehrtagesbuchungen laufen über **3–14 aufeinanderfolgende Tage** (keine Ruhetage-Abzüge), benötigen **mind. 24 Std. Vorlauf** vor Tag 1, begrenzen den Tagesdurchschnitt auf **250 km/Tag** und sind bis zu 12 Monate im Voraus buchbar.
- **Dienstzeit & Überstunden:** **12 Stunden/Tag** Standard-Dienstzeit; optionale Überstunden kosten **5 $/Std. (1.500 LKR/Std.)** vorbehaltlich der gesetzlichen Ruhezeit des Fahrers.
- **Zahlung & Stornierung (Ortszeit Sri Lanka UTC+05:30):** **100 % Vorauszahlung in LKR** über TLS-verschlüsseltes Dialog Genie Business IPG (ohne Kartengebühr). Mehrtages-Stornierung: **>= 72 Std. = 100 % Erstattung**, **24–72 Std. = 50 % Erstattung** (oder 100 % 12-Monats-Guthaben), **< 24 Std. = nicht erstattbar**. Rückzahlung binnen 5–7 Werktagen auf die Ursprungskarte (automatische IPG-Rückbuchung innerhalb von 60 Tagen).
- **Wartezeiten inklusive:** **90 Min.** kostenlose Wartezeit bei CMB-Flugankunft (Flugverfolgung); **30 Min.** an Hotels und Bahnhöfen.`,
      },
    ],
    affiliateCta: {
      title: "Ihre mehrtägige Chauffeur-Route direkt online kalkulieren",
      description:
        "Wählen Sie 3–14 aufeinanderfolgende Tage, setzen Sie Ihre Etappen auf der Karte und sehen Sie exakte gepoolte Kilometer plus USD-Festpreis (60–130 $/Tag) vor dem Bezahlen.",
      buttonText: "Mehrtages-Routenplaner öffnen",
      badge: "Direktflotte ohne Provision",
    },
    faqs: [
      {
        q: "Sind LankaWayfinder-Fahrer auch offizielle Führer innerhalb von UNESCO-Stätten?",
        a: "LankaWayfinder stellt SLTDA-geprüfte lizenzierte Fahrer ausschließlich für den Transport (nur Fahrzeug + Fahrer). Innerhalb archäologischer Stätten wie Sigiriya, Polonnaruwa und Anuradhapura besitzen offizielle CCF-Stättenführer das alleinige Führungsrecht und können vor Ort separat gebucht werden.",
      },
      {
        q: "Was passiert, wenn unsere geplante Route mehr als 110 km pro Tag umfasst?",
        a: "Der Mehrtages-Planer berechnet die zusätzlichen Kilometer vorab automatisch zum festen Fahrzeugtarif (0,35 $ Kompakt, 0,40 $ Limousine, 0,50 $ KDH Mini-Van, 0,55 $ High-Roof Van) in Ihren Festpreis ein — ohne spätere Nachverhandlung.",
      },
      {
        q: "Können wir eine 3-Tages-Tour in Colombo starten und in Galle oder Sigiriya beenden?",
        a: "Für den Online-Sofort-Checkout müssen Start und Ziel innerhalb von 160 Straßen-km ab Katunayake liegen (max. 180 km kombiniert); Einweg-Endpunkte in 121–160 km Entfernung (z. B. Galle oder Sigiriya) erfordern mindestens 5 Tourtage. Kürzere Einweg-Touren kalkulieren wir gern per WhatsApp (+94 77 405 2202).",
      },
      {
        q: "Zahlen wir eine Anzahlung oder 100 % im Voraus?",
        a: "Direktbuchungen über LankaWayfinder.tours werden zu 100 % sicher in LKR über Dialog Genie Business IPG ohne Kartenaufschlag bezahlt — abgesichert durch unsere faire Stornoregel (72h = 100 % / 24–72h = 50 % bei Mehrtagestouren; 24h = 100 % bei Transfers).",
      },
    ],
  },

  "yala-national-park-safari-entry-fee-breakdown": {
    isFullyTranslated: true,
    title: "Yala-Nationalpark Safari Kosten 2026–27: Offizielle Gazette 2292/11 Gebühren, 18 % MwSt. & Tore",
    seoTitle: "Yala Safari Kosten 2026–27: DWC-Gebühren, 18 % MwSt.",
    seoDescription:
      "Yala Safari Preise 2026–27: 25 $ Erw. / 15 $ Kind, 10 $ Jeep-Service, 300 LKR Fahrzeug plus 18 % MwSt. (~71,86 $ für 2), Tore und Sperrzeit.",
    quickAnswer:
      "Nach DWC Gazette Extraordinary Nr. 2292/11 zuzüglich 18 % Mehrwertsteuer (seit Jan. 2024) kosten offizielle Yala-Tickets für ausländische Besucher 25 $/Erwachsener, 15 $/Kind (6–12), 10 $/Jeep Servicegebühr und 300 LKR (~0,90 $) Fahrzeugeintritt × 1,18 — insgesamt ca. 71,86 $ USD für zwei Erwachsene OHNE Jeep. Mit separater 4x4-Jeep-Miete (~65 $ halbtags / ~95–105 $ ganztags ab Palatupana) ergeben sich rund 137–147 $ inkl. optionalem 10-$-Trinkgeld.",
    headline:
      "Warum veraltete Blogs noch 35 $ Eintritt und 15 % MwSt. nennen — exakte Gazette-2292/11-Formel, ePermit-QR-Codes, Palatupana vs. Katagamuwa vs. Galge und die Sperrzeit für Block 1–2.",
    category: "Wildtiere & Safaris",
    readTime: "10 Min. Lesezeit",
    imageAlt:
      "Wilder Sri-Lanka-Leopard spaziert direkt auf einer roten Sandpiste im Yala-Nationalpark",
    summary:
      "Straßenverkäufer werben oft mit „50-$-Jeeps“ und verschweigen die separaten DWC-Parktickets samt 18 % MwSt. Hier finden Sie die exakte Gazette-2292/11-Rechnung, den Tor-Vergleich, Bargeld-/ePermit-Tipps und die jährliche Sperrzeit im September/Oktober.",
    verifiedProof: {
      sourceLabel: "DWC Gazette 2292/11, IRD 18 % MwSt. & TripAdvisor Yala",
      quote:
        "Im Jeep-Preis fehlten staatliche Tickets, die 10-$-Servicegebühr pro Jeep und 18 % MwSt. Um 05:30 Uhr verlor das Kartenterminal am Tor das Netz und kostete uns das beste Morgenlicht.",
      painPointSummary:
        "Reisende unterschätzen separate Parksteuern, verlassen sich an Bargeld-Toren auf Kreditkarten oder buchen Block 1 ausgerechnet während der jährlichen Dürre-Sperrzeit.",
    },
    officialBaseline: [
      {
        label: "DWC Eintritt Erw. / Kind",
        value: "25 $ / 15 $ USD",
        detail: "Gazette Nr. 2292/11 (Nicht-SAARC; 6–12 J. Kind, unter 6 frei; SAARC 20 $/10 $)",
      },
      {
        label: "Service & Fahrzeugeintritt",
        value: "10 $/Jeep + 300 LKR",
        detail: "Servicegebühr für ausländische Gäste + ~0,90 $ Fahrzeugeintritt (300 LKR)",
      },
      {
        label: "Staatliche MwSt. (IRD)",
        value: "18 % MwSt. (seit Jan. 2024)",
        detail: "Auf Tickets + Service + Fahrzeug (~71,86 $ für 2 Erwachsene)",
      },
      {
        label: "Block 1–2 Sperrzeit 2026",
        value: "14. Sept. – 15. Okt. 2026",
        detail: "Jährliche Dürre-/Wartungspause; Blöcke 3–6 (Galge) blieben offen",
      },
    ],
    keyTakeaways: [
      "Ignorieren Sie veraltete „35 $ + 15 % MwSt.“-Blogs: Sri Lankas offizieller Kategorie-I-DWC-Tarif (Gazette Extraordinary Nr. 2292/11) liegt bei **25 $ Erwachsener / 15 $ Kind (6–12) / 10 $ Jeep-Servicegebühr / 300 LKR Fahrzeugeintritt** plus **18 % MwSt.** (gültig seit 1. Jan. 2024).",
      "Für zwei Nicht-SAARC-Erwachsene kosten allein die amtlichen Genehmigungen `(50 $ + 10 $ + ~0,90 $) × 1,18 = ~71,86 $ USD` — der private 4x4-Jeep (~21.450 LKR / ~65 $ halbtags oder ~95–105 $ ganztags ab Palatupana/Katagamuwa) kommt immer extra.",
      "Die Blöcke 1 & 2 schließen jedes Jahr zur Dürre-Erholung und Pistenwartung (2026: **14. September – 15. Oktober**, Wiedereröffnung 16. Okt.; genaue Daten variieren jährlich). Blöcke 3, 4, 5 & 6 (über Galge Gate) bleiben geöffnet.",
      "Palatupana akzeptiert LKR bar oder Karte (morgens häufig Netzabbrüche), während **Katagamuwa und Galge in der Regel nur LKR bar** annehmen. Online-QR-Tickets gibt es unter `dwc.lankagate.gov.lk/DWCEpermitApp/` (~2 % Gebühr) — oder stressfrei als Komplettpaket.",
    ],
    sections: [
      {
        id: "the-safari-math",
        title: "Exakte Gazette-2292/11-Rechnung (5 Bausteine + Rechenbeispiele)",
        content: `Wenn Sie Yala (oder jeden anderen DWC-Kategorie-I-Park: Udawalawe, Wilpattu, Minneriya, Kaudulla) selbst buchen, besteht der Gesamtpreis aus **fünf getrennten Posten** (Quelle: [DWC Gazette Nr. 2292/11 PDF](http://www.documents.gov.lk/files/egz/2022/8/2292-11_E.pdf) & Inland Revenue Department \`ird.gov.lk\`):

1. **Personentickets:** Nicht-SAARC **25 $/Erwachsener**, **15 $/Kind (6–12)**, unter 6 Jahre frei. (SAARC: 20 $/10 $; Einheimische: 150/100 LKR.)
2. **DWC-Servicegebühr:** **10,00 $ USD pro Jeep** für jedes Fahrzeug mit ausländischen/SAARC-Gästen (400 LKR rein lokal).
3. **Fahrzeugeintritt:** **300 LKR** pro Jeep/Van/Pick-up (~0,90 $ bei ~332,6 LKR/USD; Pkw 150 LKR, Bus 500 LKR).
4. **18 % MwSt.:** Berechnet auf \`(Personentickets + 10 $ Servicegebühr + 300 LKR Fahrzeug)\` — seit 1. Jan. 2024 von 15 % auf 18 % angehoben.
5. **Privater 4x4-Jeep & Fahrer:** Direkt an den Jeep-Anbieter zu zahlen (nicht an das DWC).

### Rechenbeispiele (ohne optionales 10–18 $ Trinkgeld)

| Gruppengröße (Nicht-SAARC) | DWC-Gebühren + 18 % MwSt. | Typischer Halbtags-Jeep (Palatupana) | Geschätzte Gesamtkosten |
| --- | --- | --- | --- |
| **1 Erwachsener** | \`(25 $ + 10 $ + 0,90 $) × 1,18 = 42,36 $\` | ~65 $ (~21.450 LKR) | **~107 $ USD** |
| **2 Erwachsene** | \`(50 $ + 10 $ + 0,90 $) × 1,18 = 71,86 $\` | ~65 $ (~21.450 LKR) | **~137 $ USD** |
| **2 Erw. + 1 Kind (6–12)** | \`(65 $ + 10 $ + 0,90 $) × 1,18 = 89,56 $\` | ~65 $ (~21.450 LKR) | **~155 $ USD** |

*Hinweis:* Ganztags-Jeeps ab Palatupana/Katagamuwa liegen meist bei **31.350–35.350 LKR (~95–105 $)**; am Galge Gate (Blöcke 5–6) etwas höher (~23.100 LKR / ~70 $ halbtags; ~32.900 LKR / ~100 $ ganztags). Je nach Hotelentfernung und Saison schwanken Angebote (teils 45–60 $) — fragen Sie immer ausdrücklich, ob DWC-Tickets und 18 % MwSt. enthalten sind.`,
      },
      {
        id: "yala-gates-compared",
        title: "Palatupana vs. Katagamuwa vs. Galge Gate (Zeiten, Zahlung & Andrang)",
        content: `Yala öffnet täglich **06:00–18:00 Uhr** (Morgenfahrt ~06:00–10:00, Nachmittag ~14:00/15:00–18:00). In der Hochsaison reihen sich Jeeps ab **04:30–05:30 Uhr** für den ersten Einlass auf. Rund **500 aktive/registrierte Jeeps** bedienen das Yala-Gebiet (bei laufenden DWC-Debatten über Obergrenzen zwischen 300 und 600 Fahrzeugen) — die Wahl des Tors entscheidet über Ihr Erlebnis:

| Eingangstor | Parkblöcke | Beste Basis | Zahlungsart | Andrang & Charakter |
| --- | --- | --- | --- | --- |
| **Palatupana** | Block 1 (Süd) | Tissamaharama / Kirinda | LKR bar oder Karte (morgens oft POS-Ausfälle) | Meistbesuchtes Tor; höchste Leopardendichte an Küste & Lagunen |
| **Katagamuwa** | Block 1 (Nord) / Block 2 | Kataragama | **Nur LKR bar** (passende Scheine mitnehmen) | Deutlich kürzere Schlangen als Palatupana; **bei Block 1–2 Sperre geschlossen** |
| **Galge** | Blöcke 5 & 6 | Buttala / Kataragama / Wellawaya | **Nur LKR bar** | Ruhigster, grüner Waldkorridor; **im Sept.–Okt. geöffnet**, geringere Leopardenquote |`,
      },
      {
        id: "epermit-and-closure",
        title: "DWC ePermit QR-Buchung & jährliche Dürre-Sperrzeit planen",
        content: `**Direkte Online-Vorbuchung:** Amtliche QR-ePermits lassen sich über [dwc.lankagate.gov.lk/DWCEpermitApp/](https://dwc.lankagate.gov.lk/DWCEpermitApp/) buchen (ca. 2 % Zahlungsgebühr; SMS-Abruf über \`DWC RES {NIC} {Transaction Number}\` an \`1919\`). Speichern Sie einen Offline-Screenshot — nahe der Parkgrenzen bricht der Mobilfunk oft ab.

**Sperrzeit September–Oktober:** Jedes Jahr schließt das DWC **Block 1 & 2** für etwa 4–6 Wochen zur Dürre-Erholung und Wegesanierung. **2026** waren Block 1 & 2 vom **14. September bis 15. Oktober** gesperrt (Wiedereröffnung 16. Oktober). Prüfen Sie vor Herbstflügen [dwc.gov.lk](https://www.dwc.gov.lk) — oder weichen Sie auf **Galge (Blöcke 5–6)**, **Udawalawe** oder **Wilpattu** aus (alle bleiben offen). Vergleichen Sie beide Südparks in unserem [Yala vs. Udawalawe Vergleich](/travel-guide/yala-vs-udawalawe-safari-guide/) oder im [Wilpattu vs. Yala Guide](/travel-guide/wilpattu-vs-yala-safari/).`,
      },
    ],
    affiliateCta: {
      title: "Yala-Nationalpark All-Inclusive-Safari (Tickets vorab geklärt)",
      description:
        "Offizielle DWC-Genehmigungen, 18 % MwSt., privater 4x4-Jeep, lizenzierter Fährtenleser, Hotelabholung (Tissamaharama/Yala) und kostenlose Stornierung bis 24 Std. vorab.",
      buttonText: "All-Inclusive Yala-Safari bei GetYourGuide prüfen",
      badge: "Tickets & 18 % MwSt. inklusive",
    },
    faqs: [
      {
        q: "Beträgt die Mehrwertsteuer auf Safari-Tickets 2026 in Sri Lanka 15 % oder 18 %?",
        a: "Sie beträgt 18 %. Sri Lanka erhöhte die reguläre Mehrwertsteuer zum 1. Januar 2024 von 15 % auf 18 %, und dieser Satz gilt 2026 unverändert für DWC-Personentickets, die 10-$-Jeep-Servicegebühr und die 300-LKR-Fahrzeuggebühr.",
      },
      {
        q: "Kann ich die Yala-Eintrittsgebühren am Tor in US-Dollar-Scheinen bezahlen?",
        a: "Nein — die DWC-Kassen rechnen den gesetzlichen USD-Tarif zum amtlichen Tageskurs in Sri-Lanka-Rupien (LKR) um und kassieren in LKR bar (in Palatupana zusätzlich Visa/Mastercard, sofern das Terminal Netz hat). Für Katagamuwa und Galge unbedingt LKR bar mitführen.",
      },
      {
        q: "Wann schließt Yala Block 1 für die jährliche Wartungspause?",
        a: "Üblicherweise für 4–6 Wochen zwischen September und Mitte Oktober. 2026 waren die Blöcke 1 und 2 vom 14. September bis 15. Oktober geschlossen und öffneten am 16. Oktober wieder. Die Blöcke 3, 4, 5 und 6 (inkl. Galge Gate) blieben durchgängig offen.",
      },
      {
        q: "Zahlen Kinder unter 6 Jahren DWC-Eintritt?",
        a: "Nein — Kinder unter 6 Jahren haben freien Eintritt. Kinder zwischen 6 und 12 Jahren zahlen den ausländischen Kindertarif von 15 $ USD (+ 18 % MwSt.) für Nicht-SAARC-Gäste bzw. 10 $ für SAARC-Staatsangehörige.",
      },
    ],
  },

  "colombo-airport-transfers-scam-free": {
    isFullyTranslated: true,
    title: "Flughafentransfer Colombo (CMB) 2026–27: Feste USD-Preise, BIA-Schalter & Nachtankunft",
    seoTitle: "Flughafentransfer Colombo (CMB) 2026–27: Festpreise",
    seoDescription:
      "Feste CMB-Flughafentransfers 2026–27: Colombo 34 $, Bentota 65 $, Kandy 68 $, Sigiriya 82 $, Galle 84 $, Mirissa 95 $. E03-Maut und 90 Min. Wartezeit.",
    quickAnswer:
      "Feste All-inclusive-Limousinenpreise ab Flughafen Colombo (CMB) 2026–27 bei LankaWayfinder (inkl. Benzin, E01–E04 Maut & 90 Min. Wartezeit mit Flugverfolgung): 26 $ Negombo (14 km), 34 $ Colombo (34 km), 65 $ Bentota (108 km), 68 $ Kandy (114 km), 82 $ Sigiriya (148 km), 84 $ Galle (152 km) und 95 $ Mirissa (178 km). Online buchbar ab 2 Std. Vorlauf (35-km-CMB-Zone) bzw. 4 Std. außerhalb, 100 % kostenlose Stornierung bis 24 Std. vor Abholung.",
    headline:
      "Klare Orientierung in der Ankunftshalle des Bandaranaike International Airport (CMB): alle Korridor-Festpreise, offizielle BIA-Schalter, PickMe/Uber-Regeln und sichere Nachtankunft.",
    category: "Flughafen-Logistik",
    readTime: "7 Min. Lesezeit",
    imageAlt:
      "Passagierflugzeug auf dem Vorfeld des Bandaranaike International Airport (CMB) in Katunayake bei Colombo",
    summary:
      "Wer um 01:00 Uhr nachts nach einem Langstreckenflug am CMB landet, trifft schnell auf aufdringliche Schlepper oder App-Fahrer mit Bargeld-Nachforderungen. Vergleichen Sie die drei seriösen Optionen und alle Festpreise 2026–27.",
    verifiedProof: {
      sourceLabel: "Reddit r/SriLankaTravel & BIA (airport.lk)",
      quote:
        "Bei Ankunft am CMB um 01:00 Uhr verlangten Fahrer extra Bargeld für die Autobahnmaut. Manche PickMe/Uber-Fahrer nehmen die Fahrt an und rufen dann an, man solle stornieren und bar doppelt zahlen.",
      painPointSummary:
        "Übermüdete Ankommende geraten an unlizenzierte Schlepper, App-Stornierungen und unerwartete Mautforderungen an der Schranke.",
    },
    officialBaseline: [
      {
        label: "CMB → Colombo / Negombo",
        value: "34 $ / 26 $ Limousine",
        detail: "34 km (~40 Min.) / 14 km (~22 Min.); E03-Maut 400 LKR inklusive",
      },
      {
        label: "CMB → Galle / Sigiriya",
        value: "84 $ / 82 $ Limousine",
        detail: "152 km (~2h 10m) / 148 km (~3h 15m nachts, 3,5–4,5h tagsüber)",
      },
      {
        label: "Wartezeit & Stornierung",
        value: "90 Min. gratis • 24h Storno",
        detail: "Flugverfolgung inklusive; 100 % Erstattung >= 24 Std. vorher",
      },
      {
        label: "Offizieller BIA-Schalter",
        value: "Ankunftshalle + Vorplatz",
        detail: "Feste Code-Tarife (airport.lk); +130 LKR/Mehr-km, +300 LKR/Zusatzstopp",
      },
    ],
    keyTakeaways: [
      "Gehen Sie zügig an unlizenzierten Ansprechern nach dem Zoll vorbei — nutzen Sie nur einen vorab gebuchten Fahrer mit Namensschild, den offiziellen **BIA Taxi Counter** (`airport.lk`) oder eine verifizierte App-Abholung am Außenparkplatz.",
      "Online-Direkttransfers decken alle Strecken mit Start oder Ziel innerhalb von **35 km rund um CMB** ab (Vorlauf **2 Stunden** innerhalb 35 km, **4 Stunden** außerhalb) und beinhalten die Direktfahrt plus einen 15-minütigen Erfrischungsstopp.",
      "Alle RDA-Autobahngebühren — einschließlich **E03 Katunayake–Peliyagoda (400 LKR / ~1,20 $)** — sind in LankaWayfinder-Festpreisen bereits enthalten; Hin- und Rückfahrten berechnen sich automatisch mit Faktor **1,9×**.",
      "Direkte Flughafentransfers buchen Sie bei LankaWayfinder ohne Zwischenhändler (100 % Vorauszahlung in LKR via Dialog Genie IPG, ohne Kartengebühr).",
    ],
    sections: [
      {
        id: "fixed-fare-ledger",
        title: "Feste CMB-Flughafentransfer-Tarife 2026–27 (alle 4 Fahrzeugklassen)",
        content: `Exakte Einweg-Festpreise synchronisiert mit dem Live-Rechner von LankaWayfinder (Benzin, E01–E04 Maut, Flughafenparken & 90 Min. Wartezeit inklusive):

| Ziel ab Flughafen CMB | Distanz & Fahrzeit | Kompakt | Hybrid-Limousine | KDH Mini-Van | High-Roof Van |
| --- | --- | --- | --- | --- | --- |
| **Negombo Beach** | 14 km • ~22 Min. | 23 $ | **26 $** | 31 $ | 38 $ |
| **Colombo Stadt** | 34 km • ~40 Min. | 31 $ | **34 $** | 41 $ | 49 $ |
| **Bentota / Ahungalla** | 108 km • ~1h 35m | 58 $ | **65 $** | 75 $ | 87 $ |
| **Kandy Stadt** | 114 km • ~2h 45m | 60 $ | **68 $** | 77 $ | 90 $ |
| **Sigiriya / Dambulla** | 148 km • ~3h 15m† | 73 $ | **82 $** | 93 $ | 108 $ |
| **Galle Fort / Unawatuna** | 152 km • ~2h 10m | 74 $ | **84 $** | 95 $ | 110 $ |
| **Mirissa / Weligama** | 178 km • ~2h 30m | 84 $ | **95 $** | 107 $ | 124 $ |

† *Bei freiem Nachtverkehr; tagsüber dauert CMB → Sigiriya 3,5–4,5 Std., da E04 Kadawatha–Mirigama bis 2028 im Bau bleibt. Details im [CMB → Sigiriya Transfer-Guide](/colombo-airport-to-sigiriya-transfer/).*`,
      },
      {
        id: "cmb-arrival-options",
        title: "Ihre 3 seriösen Transportoptionen am Flughafen CMB",
        content: `1. **Vorab gebuchter Privatchauffeur (empfohlen für Nachtankünfte & Familien):** Direktbuchung über die [LankaWayfinder Kartenbuchung](/getting-around/#uber-map-booking) mit Live-Flugverfolgung, Namensschild in der BIA-Ankunftslounge, **90 Minuten kostenloser Wartezeit** ab Landung, allen Mautgebühren und 24h-Stornoschutz.
2. **Offizieller Flughafen-Taxischalter (\`airport.lk\`):** Zwei Schalter in der Ankunftshalle und im äußeren Vorbau arbeiten mit festen Fahrzeug-Code-Tarifen (berichtete Richtwerte: Negombo ~3.780 LKR, Colombo Fort ~8.100 LKR — aktuellen Aushang am Schalter prüfen; zusätzlich **130 LKR/Mehr-km** und **300 LKR/Zusatzhalt**). Zuverlässig, nachts bei Europa-/Golf-Ankunftswellen aber oft mit Warteschlange.
3. **Ride-Hailing-Apps (PickMe / Uber):** Für Alleinreisende tagsüber nach Negombo oder Colombo oft am günstigsten, **aber** App-Fahrer dürfen nicht direkt am Terminal warten — Sie laufen mit Gepäck bis zum Außenparkplatz, müssen bei „Stornieren & bar zahlen“-Anrufen aufpassen und Kleingeld in LKR für die Maut (E03: 400 LKR) bereithalten.`,
      },
    ],
    affiliateCta: {
      title: "Festpreis-Transfer ab Flughafen Colombo (CMB) direkt buchen",
      description:
        "Sofortpreis per Google Maps, Empfang mit Namensschild in der BIA-Ankunftslounge, E01–E04 Maut inklusive, 90 Min. Gratis-Wartezeit und 100 % Erstattung >= 24 Std. vor Abholung.",
      buttonText: "Sofort-Transferkarte öffnen",
      badge: "Direktbuchung ohne Provision",
    },
    faqs: [
      {
        q: "Ist die Abfahrt vom Flughafen CMB um 02:00 Uhr nachts sicher?",
        a: "Ja. Nutzen Sie ausschließlich vorab gebuchte Fahrer mit Namensschild in der Ankunftslounge oder den offiziellen BIA-Taxischalter in der Halle und ignorieren Sie nicht ausgewiesene Ansprecher am Gepäckausgang.",
      },
      {
        q: "Was passiert, wenn mein Flug 3 Stunden Verspätung hat?",
        a: "Geben Sie Ihre Flugnummer bei der Buchung an. LankaWayfinder überwacht die tatsächliche Landezeit und gewährt 90 Minuten kostenlose Wartezeit ab Touchdown — bei großen Flugplanänderungen oder verpassten Anschlüssen einfach kurz per WhatsApp (+94 77 405 2202) Bescheid geben.",
      },
      {
        q: "Wo bekomme ich am Flughafen CMB eine SIM-Karte und einen Fahrerlaubnis-Eintrag?",
        a: "Offizielle Touristen-SIM-Schalter von Dialog, Mobitel und Airtel liegen direkt hinter dem Zoll in der Ankunftshalle. Wer selbst ein Auto oder Motorrad mieten will, findet im BIA-Ankunftsgang zudem den 24/7-DMT-Schalter für die temporäre Fahrerlaubnis (15.000 LKR für 1 Monat).",
      },
      {
        q: "Sollte ich nach einer Mitternachtslandung direkt nach Kandy oder Galle fahren?",
        a: "Nach einer Landung ab 23:00 Uhr ermöglichen Negombo (14 km / ~22 Min.) oder Colombo (34 km / ~40 Min.) schnellen Schlaf. Galle über E03+E01 ist selbst nachts zügig (~2h 10m), während kurvige Bergstraßen Richtung Kandy oder Ella deutlich entspannter bei Tageslicht sind.",
      },
    ],
  },

  "sigiriya-vs-pidurangala": {
    isFullyTranslated: true,
    title: "Sigiriya vs. Pidurangala 2026–27: 35 $ CCF-Ticket gegen 1.000 LKR Sonnenaufgangs-Wanderung",
    seoTitle: "Sigiriya vs. Pidurangala 2026–27: 35 $ CCF vs. 1.000 LKR",
    seoDescription:
      "Sigiriya Löwenfelsen (35 $ CCF, 07:00–17:30) vs. Pidurangala (1.000 LKR bar, 05:00–18:00): Kombi-Zeitplan am Morgen, Kleiderordnung und Klettertipps.",
    quickAnswer:
      "Der offizielle Central-Cultural-Fund-(CCF)-Eintritt zum Sigiriya-Löwenfelsen 2026–27 kostet 35 $ USD für Nicht-SAARC-Erwachsene (20 $ Kind 6–12 / SAARC Erw., unter 6 frei; geöffnet 07:00–17:30, Museum 08:00–17:00), zahlbar in LKR. Der Nachbarfelsen Pidurangala kostet 1.000 LKR (~3 $) nur bar (05:00–18:00) und bietet den ikonischen Sonnenaufgangsblick AUF Sigiriya. Ideal: beide an einem Morgen — 05:10 Uhr Pidurangala, ab 07:30–08:00 Uhr Sigiriya.",
    headline:
      "Offizielle CCF-E-Ticket-Regeln, warum Blogs fälschlich 36 $ nennen, die ungesicherte Felskletterei am Pidurangala, Hornissen-Hinweise und unser realistischer Doppel-Gipfel-Zeitplan.",
    category: "Kultur & Welterbe",
    readTime: "8 Min. Lesezeit",
    imageAlt:
      "Der Sigiriya-Löwenfelsen erhebt sich aus dem dichten Dschungel, fotografiert vom Gipfelplateau des Pidurangala-Felsens",
    summary:
      "Der Sigiriya-Löwenfelsen (35 $ CCF) bietet UNESCO-Fresken aus dem 5. Jahrhundert und Wassergärten, während Pidurangala (1.000 LKR bar) das Postkartenpanorama auf Sigiriya liefert. So entscheiden Sie — oder schaffen beide vor der Mittagshitze.",
    verifiedProof: {
      sourceLabel: "CCF (eservices.ccf.gov.lk) & r/SriLankaTravel",
      quote:
        "Pidurangala liefert für 1.000 LKR den perfekten Sonnenaufgangsblick auf Sigiriya. Wer Sigiriya erst am späten Vormittag betritt, steht auf engen Metallwendeltreppen in praller Tropensonne im Stau.",
      painPointSummary:
        "Reisende stolpern über veraltete 36-$-Angaben, erscheinen in Flip-Flops ohne kleine LKR-Scheine am Pidurangala oder besteigen Sigiriya erst in der Mittagshitze.",
    },
    officialBaseline: [
      {
        label: "Sigiriya CCF-Tarif",
        value: "35 $ Erw. / 20 $ Kind (6–12)",
        detail: "Nicht-SAARC; SAARC 20 $/10 $, <6 frei; zahlbar in LKR inkl. Museum",
      },
      {
        label: "Pidurangala Tempelspende",
        value: "1.000 LKR (~3 $) nur bar",
        detail: "Kleine Scheine um 05:00 Uhr wichtig; deckt Tempel & Pfad ab",
      },
      {
        label: "Tägliche Öffnungszeiten",
        value: "Sigiriya 07:00–17:30",
        detail: "Kasse bis ~17:00, Museum 08:00–17:00 | Pidurangala 05:00–18:00",
      },
      {
        label: "Offizielles CCF E-Ticket",
        value: "eservices.ccf.gov.lk",
        detail: "Buchungsbeleg am Schalter vorzeigen für das gedruckte Ticket",
      },
    ],
    keyTakeaways: [
      "Der offizielle Tarif des Central Cultural Fund (CCF) beträgt **35 $ USD** (Nicht-SAARC Erwachsener; 20 $ Kind 6–12; 20 $ SAARC Erw.; 10 $ SAARC Kind; unter 6 frei) — einmaliger Tageseintritt inkl. Sigiriya-Museum. Ältere Blogs nennen 36 $ wegen früherer Wechselkurs-/Steuerschwankungen.",
      "Pidurangala kostet **1.000 LKR nur bar** — nehmen Sie kleine Scheine mit, da die Kasse um 05:00 Uhr morgens kaum 5.000-LKR-Scheine wechseln kann. Sonnenaufgang ist ganzjährig ca. **05:55–06:20 Uhr**.",
      "Die letzten **10–15 Minuten am Pidurangala** erfordern steiles Klettern über Granitblöcke mit Händen und Füßen **ohne Geländer**. Tragen Sie griffige Schuhe und eine Stirnlampe; Senioren und kleine Kinder sind auf Sigiriyas gesicherten Treppen deutlich sicherer.",
      "In Sigiriyas Fresken-Wendeltreppe aus dem 5. Jahrhundert gilt striktes **Blitzverbot** (häufig komplettes Foto-/Videoverbot). Drohnen benötigen vorab eine CCF-Genehmigung; beachten Sie etwaige Hornissen-Warnhinweise.",
    ],
    sections: [
      {
        id: "side-by-side-matrix",
        title: "Sigiriya-Löwenfelsen vs. Pidurangala im Direktvergleich",
        content: `| Merkmal | Sigiriya-Löwenfelsen | Pidurangala-Felsen |
| --- | --- | --- |
| **Eintritt (Erw. Ausland)** | **35 $ USD** (CCF, in LKR; inkl. Museum) | **1.000 LKR (~3 $ USD)** nur bar |
| **Öffnungszeiten** | 07:00–17:30 (Kasse ~17:00; Museum 08:00–17:00) | 05:00–18:00 täglich |
| **Dauer gesamt** | 1,5–2,5 Std. (~1.200 Stufen) | 30–45 Min. hoch (letzte 10–15 Min. Kletterpassage) |
| **Geländer & Sicherheit** | Durchgehende Stein-/Stahltreppen & Handläufe | Unebene Waldstufen + **geländerlose Granitblöcke** |
| **Kleiderordnung** | Normale Wanderkleidung (an Schreinen respektvoll) | **Schultern & Knie bedeckt + Schuhe aus** am Tempel |
| **Highlight** | Antike Wolkenmädchen-Fresken, Spiegelwand, Löwentatzen, Palast | Ikonisches Sonnenaufgangs-Panorama **auf** Sigiriya |`,
      },
      {
        id: "the-dual-summit-playbook",
        title: "Realistischer Doppel-Gipfel-Zeitplan am Morgen (vor den Reisebussen)",
        content: `Wenn Sie trittsicher sind, schlagen Sie mit beiden Gipfeln an einem Morgen Hitze und Warteschlangen elegant:

- **05:00 Uhr:** Ankunft am Pidurangala-Tempel mit passenden **1.000-LKR-Scheinen**, Stirnlampe, griffigen Turnschuhen und Tuch/Sarong (am Eingang leihbar).
- **05:40–06:20 Uhr:** Ankunft auf dem Felsplateau, bevor der Sonnenaufgang (**05:55–06:20 Uhr**) Sigiriyas steile Ostwand über dem Dschungel vergoldet.
- **06:35–07:05 Uhr:** Abstieg (~25–30 Min.) und kurzes Frühstück im Hotel — oder direkt ein Tee auf dem Weg.
- **07:30–08:00 Uhr:** Eintritt am Sigiriya-Tor (**ab 07:00 Uhr offen**; ohne Hotelfrühstück klappt sogar 07:15 Uhr). Wer vor 08:00 Uhr startet, entgeht den Tagesbussen aus Kandy und Colombo.
- **09:30–10:15 Uhr:** Abstieg durch die Wassergärten und Besuch des klimatisierten **Sigiriya-Museums** (08:00–17:00) bei steigender Mittagshitze.

*Anreise ab Flughafen CMB?* Alle Festpreise stehen im [CMB → Sigiriya Transfer-Guide (82 $ Limousine / 93 $ KDH Van)](/colombo-airport-to-sigiriya-transfer/) — und nachmittags lässt sich perfekt eine Elefantensafari anschließen ([Minneriya vs. Kaudulla vs. Hurulu](/travel-guide/minneriya-vs-kaudulla-vs-hurulu-safari/)).`,
      },
    ],
    affiliateCta: {
      title: "Sigiriya-Löwenfelsen: Eintritt & lizenzierte Führung",
      description:
        "Stressfreier Zugang zu Sigiriya inklusive fundierter lokaler Führung durch Wassergärten, Spiegelwand und Königszitadelle. Kostenlose Stornierung bis 24 Std. vorab.",
      buttonText: "Sigiriya-Ticket & Guide bei GetYourGuide prüfen",
      badge: "Offizielles CCF-Welterbe",
    },
    faqs: [
      {
        q: "Kostet Sigiriya 35 $ oder 36 $ USD?",
        a: "Der offizielle Tarif des Central Cultural Fund (CCF) beträgt 35 $ USD für Nicht-SAARC-Erwachsene (20 $ Kind 6–12; 20 $ SAARC Erw.; 10 $ SAARC Kind; unter 6 frei), zahlbar in LKR zum CCF-Tageskurs. Ältere Blogs nennen 36 $ wegen früherer Steuer- und Wechselkursrundungen.",
      },
      {
        q: "Kann man Sigiriya-Tickets vorab online kaufen?",
        a: "Ja, über das offizielle CCF-Portal eservices.ccf.gov.lk. Beachten Sie, dass Online-Käufer ihren Beleg bzw. die Referenz trotzdem kurz am Schalter vorzeigen müssen, um das physische Einlassticket zu erhalten.",
      },
      {
        q: "Muss man sich vor Hornissen oder Wespen auf Sigiriya sorgen?",
        a: "Wilde Riesenhonigbienen nisten gelegentlich an schattigen Felsüberhängen. Bleiben Sie ruhig, vermeiden Sie Lärm bei Warnschildern und folgen Sie Anweisungen der Ranger — kurze Abschnitte können bei Unruhe vorübergehend pausieren.",
      },
      {
        q: "Ist Pidurangala für Senioren oder kleine Kinder geeignet?",
        a: "Bis ganz nach oben meist nicht. Der untere Tempel mit liegendem Buddha ist gut erreichbar, doch die letzten 10–15 Minuten erfordern Hochziehen über steile Granitblöcke ohne Geländer. Sigiriyas befestigte Stufen mit durchgehendem Handlauf sind deutlich sicherer.",
      },
    ],
  },

  "yala-vs-udawalawe-safari-guide": {
    isFullyTranslated: true,
    title: "Yala vs. Udawalawe Safari 2026–27: Leoparden vs. Elefanten, DWC-Preise & ETH-Fütterung",
    seoTitle: "Yala vs. Udawalawe Safari 2026–27: Welcher Park passt?",
    seoDescription:
      "Yala vs. Udawalawe 2026–27: identische DWC-Tickets (25 $ + 10 $/Jeep + 300 LKR + 18 % MwSt.), Jeep-Preise, ETH-Fütterungszeiten und Sperrzeit.",
    quickAnswer:
      "Yala und Udawalawe erheben 2026–27 exakt dieselbe DWC-Kategorie-I-Gebühr nach Gazette 2292/11 (25 $/Erw., 15 $/Kind 6–12, 10 $/Jeep Service, 300 LKR Fahrzeug + 18 % MwSt. = ~71,86 $ für 2 Erwachsene). Wählen Sie Yala Block 1 für die besten Leopardenchancen (Jeep ~65 $ halbtags; schließt jährlich Sept.–Mitte Okt.) oder Udawalawe (Jeep ~40–60 $ halbtags; ganzjährig offen) für nahezu garantierte Elefantenherden bei deutlich weniger Jeeps direkt auf der Strecke Ella → Südküste.",
    headline:
      "Klare Entscheidungshilfe zwischen Sri Lankas zwei berühmtesten Südparks: Landschaft, exakte Gazette-2292/11-Kosten, Fütterungszeiten im Elephant Transit Home und Sperrkalender.",
    category: "Wildtiere & Safaris",
    readTime: "7 Min. Lesezeit",
    imageAlt:
      "Wilde Sri-Lanka-Elefanten grasen auf offenem Grasland direkt neben dem türkisfarbenen Stausee von Udawalawe",
    summary:
      "Beide Nationalparks kosten exakt dieselbe staatliche DWC-Eintrittsgebühr — entscheidend ist daher dichtes Buschland mit Leoparden & mehr Jeep-Verkehr (Yala) versus weite Savannen-Elefantenherden direkt auf der Route Ella → Mirissa (Udawalawe).",
    verifiedProof: {
      sourceLabel: "DWC Gazette 2292/11 & TripAdvisor Safari-Foren",
      quote:
        "Yala ist weltberühmt für Leoparden, während Udawalawe ruhige, nahe Elefantenherden in offener Savanne ganz ohne den Jeep-Stau von Block 1 liefert.",
      painPointSummary:
        "Erstbesucher vermuten unterschiedliche Eintrittsklassen oder fahren 5 Stunden Umweg ab Mirissa nach Udawalawe statt die Safari direkt auf dem Weg von Ella einzubauen.",
    },
    officialBaseline: [
      {
        label: "DWC-Gebühr (beide Parks)",
        value: "25 $ Erw. / 15 $ Kind + 18 %",
        detail: "Plus 10 $/Jeep Service & 300 LKR Fahrzeug (~71,86 $ für 2 Erw.)",
      },
      {
        label: "Privater Halbtags-Jeep",
        value: "Yala ~65 $ | Udawalawe 40–60 $",
        detail: "Ganztag: Yala ~95–105 $ | Udawalawe ~90–120 $ (LKR je nach Saison)",
      },
      {
        label: "Öffnungszeiten (beide)",
        value: "06:00–18:00 täglich",
        detail: "Morgenfahrt ~06:00–10:00, Nachmittag ~14:00–18:00",
      },
      {
        label: "Jährliche Dürre-Sperre",
        value: "Yala zu Sept.–Okt.*",
        detail: "2026: 14. Sept.–15. Okt. (Blöcke 1–2) | Udawalawe ganzjährig offen",
      },
    ],
    keyTakeaways: [
      "Die staatlichen Parkgebühren sind in beiden Parks nach Gazette 2292/11 + 18 % MwSt. **identisch** (~71,86 $ für 2 Erwachsene vor Jeep-Miete). Udawalawe ist nur deshalb günstiger, weil private Halbtags-Jeeps dort im Schnitt **40–60 $** (~12.000–18.000 LKR) kosten statt **~65 $** (~21.450 LKR) in Yala.",
      "Wählen Sie **Udawalawe** für Familien, entspanntes Fotografieren, große Elefantenherden im offenen Grasland (Hunderte residente Elefanten) und **deutlich weniger Jeeps** als in Yala Block 1.",
      "Bonus-Stopp **Elephant Transit Home (ETH) Udawalawe**: Die Milchfütterungen der Elefantenwaisen finden **3× täglich um 10:30, 14:30 und 18:00 Uhr** statt (~20–30 Min. von erhöhter Plattform, kein Anfassen; Bar-Tickets öffnen 15–20 Min. vorab, ca. 1.000–1.500 LKR / ~3–5 $ — am Tor prüfen).",
      "Planen Sie **Ella → Mirissa / Galle**? Integrieren Sie Udawalawe ohne Umweg unterwegs mit unserem [Transit-Safari-Ablauf](/travel-guide/ella-to-mirissa-transfer-with-udawalawe-safari/).",
    ],
    sections: [
      {
        id: "park-comparison",
        title: "Direktvergleich: Yala vs. Udawalawe",
        content: `| Kriterium | Yala-Nationalpark (Block 1) | Udawalawe-Nationalpark |
| --- | --- | --- |
| **Top-Tierwelt** | **Leoparden**, Lippenbären, Krokodile, Wasservögel, Elefanten | **Nahezu garantierte Elefantenherden & Kälber**, Wasserbüffel, Greifvögel |
| **Landschaft** | Dichtes Dornbuschland, Felskuppen, Küstenlagunen | Weite offene Savanne & zentraler Stausee |
| **Jeep-Verkehr** | Hoch (~500 aktive/registrierte Jeeps im Gebiet) | **Spürbar ruhiger** & weitläufiger verteilt |
| **DWC-Tickets (2 Erw.)** | **~71,86 $** (Gazette 2292/11 + 18 % MwSt.) | **~71,86 $** (identisch) |
| **Halbtags-Jeep (3–4 Std.)** | ~21.450 LKR (~65 $ USD) | ~12.000–18.000 LKR (**~40–60 $ USD**) |
| **Ganztags-Jeep (10–12 Std.)** | ~31.350–35.350 LKR (~95–105 $) | ~25.000–35.000 LKR (**~90–120 $**) |
| **Jährliche Sperrzeit** | Blöcke 1–2 ca. Sept.–Mitte Okt. (2026: 14.09.–15.10.) | **Ganzjährig geöffnet** |
| **Beste Routenlage** | Tiefer Südosten (Tissamaharama / Kirinda / Kataragama) | **Direkt an der Achse Ella → Tangalle / Mirissa / Galle** |

Alle Detailposten, Hinweise zu reinen Bargeld-Toren und Palatupana vs. Katagamuwa vs. Galge lesen Sie in unserer [Yala-Gebührenaufschlüsselung](/travel-guide/yala-national-park-safari-entry-fee-breakdown/).`,
      },
      {
        id: "eth-bonus-stop",
        title: "Udawalawe sinnvoll mit dem ethischen Elephant Transit Home (ETH) kombinieren",
        content: `Nur 10 Minuten vom Parkeingang entfernt päppelt das staatliche DWC-**Elephant Transit Home** verwaiste Elefantenkälber für die spätere Auswilderung auf — **kein Reiten, kein Baden, kein Streicheln**.

- **Tägliche öffentliche Fütterungszeiten:** **10:30 Uhr**, **14:30 Uhr** und **18:00 Uhr** *(die alte 12:00-Uhr-Fütterung von vor 2020 gibt es nicht mehr).*
- **Beobachtungsdauer:** ~20–30 Minuten von einer erhöhten, abgezäunten Tribüne.
- **Eintritt:** Der Bar-Kassenschalter öffnet 15–20 Minuten vorher (ca. **1.000–1.500 LKR / ~3–5 $ USD** — aktuellen Aushang am Eingang prüfen).

*Praxis-Tipp:* Nach einer **Morgensafari (06:00–10:00 Uhr)** fahren Sie nahtlos zur **10:30-Uhr-Fütterung**. Bei einer **Nachmittagssafari (14:00–17:30 Uhr)** passt die **14:30-Uhr-** oder direkt im Anschluss die **18:00-Uhr-Fütterung**.`,
      },
    ],
    affiliateCta: {
      title: "Udawalawe-Nationalpark: Private 4x4-Elefantensafari",
      description:
        "Vorab organisierter offener 4x4-Jeep, volle Transparenz bei DWC-Tickets & 18 % MwSt., erfahrener Fährtenleser und Abholung rund um Udawalawe. 24h kostenlose Stornierung.",
      buttonText: "Udawalawe-Safari bei GetYourGuide prüfen",
      badge: "Entspannte Elefanten-Savanne",
    },
    faqs: [
      {
        q: "Kann ich Udawalawe direkt auf der Fahrt von Ella nach Mirissa besuchen?",
        a: "Ja — der Park liegt direkt auf der Verbindung vom Hochland an die Südküste (~90–95 km ab Ella, danach ~95–110 km bis Mirissa). Ihr Gepäck bleibt sicher verschlossen beim Privatfahrer am Tor, während Sie in den 4x4-Jeep umsteigen.",
      },
      {
        q: "Eignet sich Yala oder Udawalawe besser für Familien mit Kindern?",
        a: "Für Kinder ist Udawalawe meist die bessere Wahl: Die Pisten rund um den Stausee sind ruhiger, Elefantenherden zeigen sich schnell ohne langes Suchen und es gibt deutlich weniger Jeep-Staus als in Yala Block 1.",
      },
      {
        q: "Wann sind 2026 die Fütterungszeiten im Elephant Transit Home?",
        a: "Dreimal täglich öffentlich: um 10:30, 14:30 und 18:00 Uhr (der frühere 12:00-Uhr-Termin findet nicht mehr statt). Planen Sie 15–20 Minuten Vorlauf und LKR-Bargeld für den Schalter ein.",
      },
    ],
  },

  // --- Hub card metadata (German) for remaining 9 guides (detail pages remain noindex, follow until body translated) ---
  "mirissa-ethical-whale-watching": {
    isFullyTranslated: false,
    title: "Mirissa Walbeobachtung 2026–27: Ethische DWC-Boote & Saison",
    category: "Meer & Wale",
    readTime: "8 Min. Lesezeit",
    summary:
      "Blauwale verantwortungsvoll vor Mirissa (Nov.–Apr.) und Trincomalee (Mai–Okt.) beobachten: Gazette-1774/27-Regeln (100 m Abstand), Preise 40–75 $ und Seekrankheits-Tipps.",
  },
  "sri-lanka-weather-monsoon-guide": {
    isFullyTranslated: false,
    title: "Sri Lanka Wetter & Doppel-Monsun 2026–27: Monats-Matrix",
    category: "Wetter & Reisezeit",
    readTime: "7 Min. Lesezeit",
    summary:
      "Die offizielle 4-Jahreszeiten-Matrix (Yala Mai–Sept. vs. Maha Dez.–Feb. und Zwischenmonsune), damit Sie in jedem Monat die trockene Küste wählen.",
  },
  "kandy-to-ella-scenic-train-guide": {
    isFullyTranslated: false,
    title: "Zug Kandy nach Ella 2026–27: Klassen, Sitzseiten & Fahrpläne",
    category: "Bergland & Zugreisen",
    readTime: "8 Min. Lesezeit",
    summary:
      "1., 2., 3. Klasse und Ella Odyssey im Vergleich, angepasste Nanu-Oya–Ella-Fahrzeiten Dez. 2026 und die optimale linke/rechte Fensterseite.",
  },
  "sri-lanka-chauffeur-etiquette-fares": {
    isFullyTranslated: false,
    title: "Chauffeur-Knigge Sri Lanka 2026–27: 12h-Dienst, Unterkunft & Trinkgeld",
    category: "Auto & Fahrer",
    readTime: "6 Min. Lesezeit",
    summary:
      "12-Stunden-Tagesdienst (5 $/Std. Überstunden), Fahrerunterkünfte in Hotels & Villen, faire Trinkgeld-Richtwerte und höfliche Anti-Umweg-Formulierungen.",
  },
  "minneriya-vs-kaudulla-vs-hurulu-safari": {
    isFullyTranslated: false,
    title: "Minneriya vs. Kaudulla vs. Hurulu 2026–27: Elefanten-Kalender & Preise",
    category: "Wildtiere & Safaris",
    readTime: "8 Min. Lesezeit",
    summary:
      "DWC-Tarife (Minneriya & Kaudulla) vs. günstiges Forest-Dept-Ticket im Hurulu Eco Park plus Wasserstandswechsel durch den Moragahakanda-Stausee.",
  },
  "wilpattu-vs-yala-safari": {
    isFullyTranslated: false,
    title: "Wilpattu vs. Yala Safari 2026–27: Ruhiger Urwald gegen Block 1",
    category: "Wildtiere & Safaris",
    readTime: "7 Min. Lesezeit",
    summary:
      "Beide Parks kosten die gleiche DWC-Gebühr: Vergleichen Sie Wilpattus ruhige Seenlandschaft im Nordwesten mit Yalas Küstendornbusch im Süden.",
  },
  "self-drive-vs-car-with-driver-sri-lanka": {
    isFullyTranslated: false,
    title: "Selbstfahren vs. Mietwagen mit Fahrer in Sri Lanka 2026–27",
    category: "Auto & Fahrer",
    readTime: "7 Min. Lesezeit",
    summary:
      "DMT-Pflichtgenehmigung am Flughafen CMB (15.000 LKR), Linksverkehr-Realität und ehrlicher Kostenvergleich zwischen Selbstfahrer und Privatchauffeur.",
  },
  "colombo-airport-to-sigiriya-transfer-cost": {
    isFullyTranslated: false,
    title: "Flughafen Colombo (CMB) nach Sigiriya 2026–27: 82 $ Festpreis & Route",
    category: "Flughafen-Logistik",
    readTime: "6 Min. Lesezeit",
    summary:
      "148 km Direkttransfer vom Flughafen CMB nach Sigiriya & Dambulla (82 $ Limousine / 93 $ KDH Van), realistische Fahrzeiten und E04-Baustellenstatus.",
  },
  "ella-to-mirissa-transfer-with-udawalawe-safari": {
    isFullyTranslated: false,
    title: "Ella nach Mirissa mit Udawalawe-Safari 2026–27: Transit-Zeitplan",
    category: "Wildtiere & Safaris",
    readTime: "6 Min. Lesezeit",
    summary:
      "Verbinden Sie den Hochland-Südküsten-Transfer nahtlos mit einer 3-stündigen Udawalawe-Elefantensafari — Koffer bleiben verschlossen beim Fahrer am Tor.",
  },
};
