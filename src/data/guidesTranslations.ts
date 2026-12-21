import type { SupportedLanguage } from '../i18n/languages';
import type { GuideData } from './guidesData';

export interface LocalizedGuideOverride {
  title?: string;
  headline?: string;
  category?: string;
  summary?: string;
  keyTakeaways?: string[];
  officialBaseline?: Array<{ label: string; value: string; detail: string }>;
  faqs?: Array<{ q: string; a: string }>;
  affiliateCta?: {
    title?: string;
    description?: string;
    buttonText?: string;
    badge?: string;
  };
}

export const guidesTranslations: Partial<Record<SupportedLanguage, Record<string, LocalizedGuideOverride>>> = {
  de: {
    'kandy-to-ella-train-sold-out': {
      title: 'Zug Kandy nach Ella ausverkauft: Echte Alternativen & Gepäck-Trick',
      headline: 'Was tun, wenn Sri Lanka Railways 30 Tage im Voraus ausgebucht ist: Beobachtungswagen, 12Go-Risiken und perfekte Straße-Schiene-Kombination.',
      category: 'Bergland & Zugreisen',
      summary: 'Reservierte Sitzplätze im Zug Kandy–Ella sind online oft in wenigen Minuten vergriffen. Hier ist der bewährte Plan: Gepäcktransport per Fahrer und beste Aussichten auf Teefelder.',
      keyTakeaways: [
        'Die offizielle Ticketreservierung öffnet exakt 30 Tage vorher um 09:00 Uhr Ortszeit, doch ausländische Kreditkarten scheitern oft am SMS-OTP-Code.',
        'Der malerischste Streckenabschnitt liegt zwischen Nanu Oya (Nuwara Eliya) und Demodara (ca. 2,5 Stunden).',
        'Schleppen Sie keine Koffer in unreservierte Waggons. Lassen Sie Ihr Gepäck im privaten Wagen vorausfahren, während Sie die Aussicht genießen.',
        'GetYourGuide bietet vorab gesicherte Kontingente lizenzierter Partner mit kostenloser Stornierung bis 24 Stunden vor Abfahrt.'
      ],
      faqs: [
        {
          q: 'Was tun, wenn alle Tickets von Kandy nach Ella ausverkauft sind?',
          a: 'Buchen Sie ein GetYourGuide-Kombi-Ticket mit Fahrer oder fahren Sie nur die schönste Teilstrecke ab Nanu Oya. Ihr Fahrer bringt das Gepäck sicher voraus zum Hotel in Ella.'
        },
        {
          q: 'Welche Klasse ist für Fotos am besten geeignet: 1. oder 2. Klasse?',
          a: 'Die 2. Klasse mit Reservierung ist ideal: Fenster lassen sich öffnen und man kann an den offenen Türen der Waggons spektakuläre Landschaftsfotos aufnehmen.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Sri Lanka Fahrer Kostenrechner: Faire Tarife ohne Vermittlertricks (2026–27)',
      headline: 'Echte Tagespreise für Mietwagen mit Fahrer in Sri Lanka: Benzin, Autobahngebühren, Unterkünfte und Kilometerabrechnung.',
      category: 'Auto & Fahrer',
      summary: 'Vermeiden Sie undurchsichtige Angebote und Provisionsfallen bei Gewürzgärten. Unser transparenter Kostenrechner zeigt faire Festpreise für Limousinen und Vans.',
      keyTakeaways: [
        'Ein fairer Festpreis für eine moderne Hybrid-Limousine mit Fahrer liegt bei 80 $ pro Tag inklusive Benzin und Maut.',
        'Buchen Sie Ihre Hotels stets selbst. Wir bieten ausschließlich Fahrzeug und lizenzierten Fahrer ohne Hotelaufschläge an.',
        'Überprüfen Sie vor Fahrtantritt, ob Fahrerunterkunft und Verpflegung bereits im Angebot enthalten sind.'
      ],
      faqs: [
        {
          q: 'Muss ich für das Essen und Hotel des Fahrers bezahlen?',
          a: 'Nein. Bei unseren Festpreisangeboten sind Verpflegung und Übernachtung des Fahrers bereits vollständig im Tagessatz enthalten.'
        }
      ]
    },
    'yala-national-park-safari-entry-fee-breakdown': {
      title: 'Yala Nationalpark Safari Eintrittspreise: Gebührenaufstellung (2026–27)',
      headline: 'Offizielle DWC-Parkgebühren, 4x4-Jeep-Kosten und Steuern: Wie Sie überteuerte Buchungen am Gate vermeiden.',
      category: 'Wildtiere & Safaris',
      summary: 'Detaillierte Kostenübersicht für den Yala-Nationalpark inklusive DWC-Genehmigungen, Mehrwertsteuer und privatem 4x4-Jeep mit erfahrenem Fährtenleser.',
      keyTakeaways: [
        'Die offizielle DWC-Gebühr (Gazette Nr. 2292/11) beträgt 25 $ pro Erwachsenem (15 $ Kind) plus 10 $ Jeep-Servicegebühr, 300 LKR Fahrzeugeintritt und 18 % Mehrwertsteuer.',
        'Privat geführte 4x4-Safaris bieten ungestörte Tierbeobachtungen abseits der Massen am Palatupana-Haupttor.'
      ],
      faqs: [
        {
          q: 'Sind Parkgebühren bei GetYourGuide-Touren enthalten?',
          a: 'Ja, unsere empfohlenen Touren enthalten bereits alle offiziellen DWC-Genehmigungen und Jeep-Kosten ohne versteckte Nachzahlungen.'
        }
      ]
    },
    'colombo-airport-transfers-scam-free': {
      title: 'Flughafentransfer Colombo (CMB): Zuverlässige Festpreise ohne Abzocke',
      headline: 'Offizielle Autobahngebühren, klimatisierte Abholung und faire Tarife nach Galle, Kandy und Sigiriya.',
      category: 'Auto & Fahrer',
      summary: 'Sicherer Flughafentransfer ab Colombo Bandaranaike International Airport (CMB) direkt an die Südküste oder ins Hochland zu garantierten Festpreisen.',
      keyTakeaways: [
        'Offizielle Schnellstraßenmaut (E01/E03) sollte immer im Festpreis inbegriffen sein.',
        'Vermeiden Sie inoffizielle Schalter in der Ankunftshalle und buchen Sie Ihren Transfer mit Namensschild im Voraus.'
      ],
      faqs: [
        {
          q: 'Wie lange dauert die Fahrt vom Flughafen nach Galle?',
          a: 'Über den Expressway E01 dauert der Transfer ca. 2 bis 2,5 Stunden bei flüssigem Verkehr.'
        }
      ]
    },
    'sigiriya-vs-pidurangala': {
      title: 'Sigiriya oder Pidurangala: Welcher Felsen lohnt sich wirklich?',
      headline: 'Löwenfelsen gegen Pidurangala: Eintrittspreise, Sonnenaufgangs-Erlebnis und Schwierigkeitsgrad im Vergleich.',
      category: 'Kultur & Welterbe',
      summary: 'Sigiriya bietet antike Fresken und Palastruinen für 36 $, während Pidurangala für 3 $ den atemberaubendsten Panoramablick auf den Löwenfelsen bietet.',
      keyTakeaways: [
        'Klettern Sie zum Sonnenaufgang auf Pidurangala für den besten Blick auf Sigiriya im ersten Morgenlicht.',
        'Besuchen Sie Sigiriya am späten Nachmittag, um Hitze und Reisegruppen zu umgehen.'
      ],
      faqs: [
        {
          q: 'Kann man beide Felsen an einem Tag besteigen?',
          a: 'Ja. Am besten Pidurangala um 05:30 Uhr morgens und Sigiriya ab 15:30 Uhr nachmittags.'
        }
      ]
    },
    'yala-vs-udawalawe-safari-guide': {
      title: 'Yala oder Udawalawe: Welcher Safaripark ist der beste für Sie?',
      headline: 'Leoparden-Chancen gegen garantierte Elefantenherden: Safari-Vergleich für Sri Lanka (2026–27).',
      category: 'Wildtiere & Safaris',
      summary: 'Yala lockt mit der weltweit höchsten Leopardendichte, während Udawalawe ganzjährig Hunderte wilder Elefanten an den Wasserlöchern garantiert.',
      keyTakeaways: [
        'Wählen Sie Udawalawe für entspannte, garantierte Elefantensichtungen ohne Gedränge.',
        'Wählen Sie Yala, wenn Sie bereit sind für eine gezielte Leoparden- und Lippenbärensuche.'
      ],
      faqs: [
        {
          q: 'Welcher Park eignet sich besser für Kinder?',
          a: 'Udawalawe ist für Familien ideal, da Elefanten und Vögel binnen weniger Minuten nach Einfahrt sichtbar sind.'
        }
      ]
    }
  },
  fr: {
    'kandy-to-ella-train-sold-out': {
      title: 'Train Kandy-Ella Complet : Alternatives Vérifiées & Astuce Bagages',
      headline: 'Que faire quand les billets Sri Lanka Railways sont épuisés 30 jours avant : voitures panoramiques et relais bagages par chauffeur.',
      category: 'Hauts Plateaux & Train',
      summary: 'Les billets réservés Kandy-Ella se vendent en quelques minutes en ligne. Découvrez notre solution éprouvée avec transport des bagages en voiture privée.',
      keyTakeaways: [
        'Les réservations ouvrent 30 jours à l’avance à 09h00, mais les cartes étrangères échouent souvent à la vérification OTP.',
        'La portion la plus spectaculaire se situe entre Nanu Oya et Demodara (2h30).',
        'Ne montez pas avec de lourdes valises en 3e classe. Laissez votre chauffeur les transporter directement à votre hôtel à Ella.'
      ],
      faqs: [
        {
          q: 'Que faire si les billets de train Kandy–Ella sont introuvables ?',
          a: 'Prenez une place sur le tronçon Nanu Oya–Ella ou réservez un forfait certifié GetYourGuide avec transfert de bagages inclus.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Prix Chauffeur Privé Sri Lanka : Tarifs Réels Sans Pièges (2026–27)',
      headline: 'Simulateur de coût journalier pour voiture avec chauffeur au Sri Lanka : carburant, péages d’autoroute et hébergement inclus.',
      category: 'Voiture & Chauffeur',
      summary: 'Évitez les commissions cachées et les magasins obligatoires. Notre simulateur vous donne les tarifs forfaitaires réels par catégorie de véhicule.',
      keyTakeaways: [
        'Un tarif juste pour une berline hybride moderne avec chauffeur est de 80 $ par jour tout compris.',
        'Nous fournissons strictement le véhicule et le chauffeur : vous réservez vos hôtels librement sans majoration.'
      ],
      faqs: [
        {
          q: 'Dois-je payer les repas et l’hôtel du chauffeur ?',
          a: 'Non, tous les frais de bouche et de logement du chauffeur sont compris dans notre forfait journalier.'
        }
      ]
    },
    'yala-vs-udawalawe-safari-guide': {
      title: 'Yala ou Udawalawe : Quel Safari Choisir au Sri Lanka (2026–27) ?',
      headline: 'Léopards rares contre troupeaux d’éléphants garantis : comparatif impartial des parcs nationaux.',
      category: 'Faune & Safaris',
      summary: 'Yala offre la plus grande densité de léopards d’Asie, tandis qu’Udawalawe garantit l’observation de centaines d’éléphants sauvages toute l’année.',
      keyTakeaways: [
        'Udawalawe est parfait pour voir des éléphants en toute tranquillité.',
        'Yala est idéal pour les passionnés de grands prédateurs et de léopards.'
      ],
      faqs: [
        {
          q: 'Peut-on faire le safari d’Udawalawe entre Ella et Mirissa ?',
          a: 'Oui, c’est le trajet le plus intelligent : faites le safari en route pendant que votre chauffeur garde vos bagages au frais.'
        }
      ]
    }
  },
  ru: {
    'kandy-to-ella-train-sold-out': {
      title: 'Поезд Канди — Элла раскуплен: реальные альтернативы и перевозка багажа',
      headline: 'Что делать, если билеты на поезд раскуплены за 30 дней: обзорные вагоны, надежные маршруты и авто-сопровождение.',
      category: 'Горы и поезд',
      summary: 'Билеты на живописный поезд раскупаются ботами за считанные минуты. Узнайте, как проехать самый красивый участок без тяжелых чемоданов.',
      keyTakeaways: [
        'Самый красивый участок дороги — между Нану-Ойя (Нувара-Элия) и Эллой (около 2,5 часов).',
        'Не тащите тяжелый багаж в вагон: личный водитель отвезет вещи в отель на машине, а вы поедете налегке.'
      ],
      faqs: [
        {
          q: 'Что делать, если билетов на поезд Канди — Элла нет в кассах?',
          a: 'Возьмите билеты на живописный отрезок Нану-Ойя — Элла или закажите подтвержденное бронирование через GetYourGuide.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Сколько стоит водитель на Шри-Ланке: калькулятор честных цен (2026–27)',
      headline: 'Реальная стоимость аренды авто с водителем: бензин, платные дороги, ночлег водителя и километраж.',
      category: 'Авто с водителем',
      summary: 'Прозрачные тарифы без навязанных магазинов и скрытых доплат. Калькулятор стоимости по 4 категориям автомобилей.',
      keyTakeaways: [
        'Честная цена за комфортный гибридный седан с водителем составляет $80 в день со всем включенным.',
        'Вы бронируете любые отели самостоятельно: мы предоставляем только застрахованный автомобиль и водителя.'
      ],
      faqs: [
        {
          q: 'Нужно ли оплачивать питание и жилье водителю?',
          a: 'Нет, все расходы водителя на питание и проживание уже включены в фиксированную суточную ставку.'
        }
      ]
    }
  },
  it: {
    'kandy-to-ella-train-sold-out': {
      title: 'Treno Kandy-Ella Esaurito: Alternative Verificate & Trucco Bagagli',
      headline: 'Cosa fare quando i biglietti delle ferrovie sono esauriti 30 giorni prima: carrozze panoramiche e staffetta bagagli con autista.',
      category: 'Montagne & Treni',
      summary: 'I posti riservati sul treno panoramico finiscono in pochi minuti. Ecco la guida collaudata per godersi il viaggio senza stress con autista al seguito.',
      keyTakeaways: [
        'Il tratto più scenografico è tra Nanu Oya ed Ella (circa 2 ore e mezza).',
        'Non portare valigie ingombranti sul treno: lasciale in auto con il tuo autista privato.'
      ],
      faqs: [
        {
          q: 'Cosa fare se i biglietti del treno Kandy-Ella sono tutti esauriti?',
          a: 'Percorri la tratta Nanu Oya–Ella oppure prenota un tour verificato GetYourGuide con garanzia di cancellazione fino a 24 ore prima.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Costo Autista Sri Lanka: Tariffe Trasparenti Senza Truffe (2026–27)',
      headline: 'Quanto costa un autista privato in Sri Lanka: carburante, pedaggi autostradali e alloggio inclusi.',
      category: 'Auto con Autista',
      summary: 'Evita fermate commerciali forzate. Calcola il preventivo esatto per auto e minivan con autista privato autorizzato.',
      keyTakeaways: [
        'La tariffa equa per una berlina ibrida moderna è di $80 al giorno tutto incluso.',
        'Nessun obbligo di hotel: prenoti i tuoi alloggi liberamente.'
      ],
      faqs: [
        {
          q: 'Devo pagare vitto e alloggio all’autista?',
          a: 'No, vitto e pernottamento dell’autista sono già interamente coperti nella tariffa giornaliera.'
        }
      ]
    }
  },
  es: {
    'kandy-to-ella-train-sold-out': {
      title: 'Tren Kandy a Ella Agotado: Alternativas y Truco del Equipaje',
      headline: 'Qué hacer si los billetes de tren en Sri Lanka se agotan con 30 días de antelación: tramos clave y custodia de equipaje.',
      category: 'Tierras Altas y Tren',
      summary: 'Los billetes reservados del tren Kandy-Ella vuelan en minutos. Conoce cómo hacer el tramo más bonito sin cargar maletas gracias a tu chófer privado.',
      keyTakeaways: [
        'El tramo de mayor belleza paisajística discurre entre Nanu Oya y Demodara (2,5 horas).',
        'No subas maletas grandes al tren. Tu chófer las llevará por carretera hasta tu hotel en Ella.'
      ],
      faqs: [
        {
          q: '¿Qué hacer si los billetes de Kandy a Ella están totalmente agotados?',
          a: 'Reserva únicamente el tramo Nanu Oya a Ella o contrata un paquete con cupo asignado en GetYourGuide con cancelación gratuita.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Precio de Chófer en Sri Lanka: Tarifas Reales Sin Trampas (2026–27)',
      headline: 'Calcula el coste diario de coche con conductor en Sri Lanka: gasolina, peajes y alojamiento del chófer incluidos.',
      category: 'Coche con Chófer',
      summary: 'Precios transparentes y sin desvíos comerciales forzados. Compara tarifas diarias para berlinas híbridas y furgonetas.',
      keyTakeaways: [
        'La tarifa justa para un sedán híbrido con chófer es de 80 $ al día con todo incluido.',
        'Nosotros proporcionamos estrictamente el vehículo y chófer: tú reservas tus hoteles con libertad.'
      ],
      faqs: [
        {
          q: '¿Tengo que pagar las comidas o el alojamiento del chófer?',
          a: 'No, todos los gastos personales del chófer están completamente incluidos en la tarifa diaria acordada.'
        }
      ]
    }
  }
};

export function getLocalizedGuide(guide: GuideData, lang: SupportedLanguage): GuideData {
  if (lang === 'en') return guide;
  const langOverrides = guidesTranslations[lang];
  const override = langOverrides ? langOverrides[guide.slug] : undefined;
  if (!override) return guide;

  return {
    ...guide,
    title: override.title || guide.title,
    headline: override.headline || guide.headline,
    category: override.category || guide.category,
    summary: override.summary || guide.summary,
    keyTakeaways: override.keyTakeaways || guide.keyTakeaways,
    officialBaseline: override.officialBaseline || guide.officialBaseline,
    faqs: override.faqs || guide.faqs,
    affiliateCta: {
      ...guide.affiliateCta,
      ...(override.affiliateCta || {})
    }
  };
}
