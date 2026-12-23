import type { SupportedLanguage } from '../i18n/languages';
import type { GuideData } from './guidesData';
import { deGuides } from './guides/de';
import indexableLocales from './guides/indexable-locales.json';

export interface LocalizedGuideOverride {
  isFullyTranslated?: boolean;
  title?: string;
  seoTitle?: string;
  seoDescription?: string;
  quickAnswer?: string;
  headline?: string;
  category?: string;
  readTime?: string;
  imageAlt?: string;
  summary?: string;
  verifiedProof?: Partial<GuideData['verifiedProof']>;
  keyTakeaways?: string[];
  officialBaseline?: Array<{ label: string; value: string; detail: string }>;
  sections?: Array<{ id: string; title: string; content: string }>;
  faqs?: Array<{ q: string; a: string }>;
  affiliateCta?: {
    title?: string;
    description?: string;
    buttonText?: string;
    badge?: string;
  };
}

export const guidesTranslations: Partial<Record<SupportedLanguage, Record<string, LocalizedGuideOverride>>> = {
  de: deGuides,
  fr: {
    'kandy-to-ella-train-sold-out': {
      title: 'Train Kandy à Ella Complet : Alternatives & Transfert de Bagages',
      headline: 'Comment sauver votre voyage si les billets Sri Lanka Railways sont complets : astuce Nanu Oya et relais bagages par chauffeur.',
      category: 'Train & Hauts Plateaux',
      summary: 'Les billets réservés Kandy-Ella partent en quelques minutes. Voici comment profiter des plus beaux panoramas sans valises encombrantes.',
      keyTakeaways: [
        'Les réservations ouvrent 30 jours à l\'avance mais les cartes bancaires étrangères échouent souvent à l\'étape 3D-Secure SMS.',
        'Le tronçon le plus spectaculaire se situe entre Nanu Oya (Nuwara Eliya) et Demodara (environ 2h30).',
        'Laissez vos lourdes valises dans la voiture climatisée de votre chauffeur pendant votre trajet en train panoramique.'
      ],
      faqs: [
        {
          q: 'Que faire si le train Kandy-Ella est complet ?',
          a: 'Utilisez le relais routier jusqu\'à la gare de Nanu Oya ou réservez une allocation partenaire sur GetYourGuide avec annulation gratuite.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Tarif Chauffeur Privé Sri Lanka : Calculateur Sans Arnaque (2026–27)',
      headline: 'Les vrais prix journaliers d\'une voiture avec chauffeur au Sri Lanka : carburant, péages, logement du chauffeur et zéro commission.',
      category: 'Voiture & Chauffeur',
      summary: 'Évitez les faux tarifs bas compensés par des arrêts forcés dans les jardins d\'épices. Calculez votre devis transparent berline ou van.',
      keyTakeaways: [
        'Le tarif juste tout compris pour une berline hybride récente est de 80 $ par jour avec carburant et péages.',
        'Vous réservez vos propres hôtels en toute liberté : nos tarifs couvrent strictement le véhicule et le chauffeur.'
      ],
      faqs: [
        {
          q: 'Dois-je payer l\'hôtel et les repas du chauffeur ?',
          a: 'Non. Les repas et l\'hébergement du chauffeur sont intégralement inclus dans nos tarifs journaliers fixes.'
        }
      ]
    },
    'yala-vs-udawalawe-safari-guide': {
      title: 'Safari Yala ou Udawalawe : Quel Parc National Choisir ? (2026–27)',
      headline: 'Léopards et lagunes à Yala contre troupeaux d\'éléphants garantis à Udawalawe : comparaison des foules, coûts et itinéraires.',
      category: 'Faune & Safaris',
      summary: 'Choisissez Yala Block 1 pour traquer le léopard du Sri Lanka, ou Udawalawe pour observer des éléphants sauvages en toute tranquillité sur la route de la côte sud.',
      keyTakeaways: [
        'Yala abrite l\'une des plus fortes densités de léopards au monde mais exige un départ dès 05h30 pour éviter la foule.',
        'Udawalawe garantit l\'observation de grands troupeaux d\'éléphants et s\'intègre idéalement lors du transfert d\'Ella vers Mirissa.'
      ]
    }
  },
  ru: {
    'kandy-to-ella-train-sold-out': {
      title: 'Билеты на поезд Канди — Элла раскуплены: решения и лайфхак с багажом',
      headline: 'Что делать, если билеты Sri Lanka Railways закончились за 30 дней: участок Нану-Ойя и доставка чемоданов водителем.',
      category: 'Поезда и горы',
      summary: 'Места с резервацией в поезд Канди — Элла раскупают за минуты. Узнайте, как проехать самый живописный отрезок налегке без тяжелых чемоданов.',
      keyTakeaways: [
        'Самый красивый горный участок пути проходит между станциями Нану-Ойя (Нувара-Элия) и Элла.',
        'Не берите большие чемоданы в переполненные вагоны: ваш водитель отвезет багаж по трассе и встретит вас на перроне.'
      ],
      faqs: [
        {
          q: 'Как уехать на поезде в Эллу, если нет билетов онлайн?',
          a: 'Забронируйте пакет с гарантированной квотой через GetYourGuide или проедьте самый живописный отрезок от Нану-Ойя.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Аренда авто с водителем на Шри-Ланке: честный расчет цены (2026–27)',
      headline: 'Реальные тарифы на машину и минивэн с водителем: бензин, платные трассы, проживание шофера и защита от навязывания магазинов.',
      category: 'Авто и водитель',
      summary: 'Прозрачный калькулятор стоимости авто с водителем без скрытых комиссий и обязательных заездов в сады специй.',
      keyTakeaways: [
        'Честная цена за комфортный гибридный седан — 80 $ в день с бензином, платными дорогами и питанием водителя.',
        'Мы предоставляем строго транспорт и водителя, отели вы бронируете самостоятельно без наценок.'
      ],
      faqs: [
        {
          q: 'Нужно ли отдельно оплачивать жилье и еду водителя?',
          a: 'Нет, питание и ночлег водителя полностью включены в фиксированный дневной тариф.'
        }
      ]
    }
  },
  it: {
    'kandy-to-ella-train-sold-out': {
      title: 'Treno Kandy - Ella Tutto Esaurito: Alternative Reali e Trucco Bagagli',
      headline: 'Come organizzare il viaggio panoramico tra le piantagioni di tè se i posti sono esauriti: tratta Nanu Oya e trasporto valigie con autista.',
      category: 'Treni & Montagne',
      summary: 'I posti prenotati sul treno Kandy-Ella si esauriscono in pochi minuti. Scopri come goderti il tratto migliore senza trascinare valigie pesanti.',
      keyTakeaways: [
        'Il tratto più spettacolare è tra Nanu Oya (Nuwara Eliya) ed Ella (circa 2 ore e mezza).',
        'Lascia le valigie al sicuro nell\'auto del tuo autista privato che ti attenderà direttamente alla stazione di arrivo.'
      ],
      faqs: [
        {
          q: 'Cosa fare se il treno Kandy-Ella è tutto esaurito online?',
          a: 'Prenota la tratta breve da Nanu Oya oppure scegli un pacchetto con posto garantito su GetYourGuide con cancellazione gratuita.'
        }
      ]
    },
    'sri-lanka-driver-cost-calculator-without-scams': {
      title: 'Auto con Autista in Sri Lanka: Calcolatore Prezzi Reali (2026–27)',
      headline: 'Tariffe trasparenti per noleggio con conducente in Sri Lanka: carburante, autostrade, vitto dell\'autista e zero trappole turistiche.',
      category: 'Auto & Autista',
      summary: 'Evita preventivi troppo bassi nascosti da soste forzate nei negozi di spezie e gemme. Calcola il costo reale per berlina o minivan.',
      keyTakeaways: [
        'Una tariffa onesta tutto incluso per una berlina ibrida è di 80 $ al giorno, comprensiva di benzina e pedaggi.',
        'Forniamo esclusivamente veicolo e autista: prenoti i tuoi hotel in totale libertà.'
      ],
      faqs: [
        {
          q: 'Devo pagare l\'hotel e i pasti per l\'autista?',
          a: 'No, vitto e alloggio dell\'autista sono già inclusi nella tariffa giornaliera fissa.'
        }
      ]
    }
  },
  es: {
    'kandy-to-ella-train-sold-out': {
      title: 'Tren Kandy a Ella Agotado: Alternativas Reales y Truco de Equipaje',
      headline: 'Qué hacer cuando los asientos de Sri Lanka Railways se agotan 30 días antes: tramo Nanu Oya y traslado de maletas con chófer.',
      category: 'Trenes y Montaña',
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

const indexableHubSet = new Set<string>(indexableLocales.hubs || []);
const indexableGuideMap: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(indexableLocales.guides || {}).map(([lang, slugs]) => [lang, new Set(slugs)])
);

export function isGuideHubIndexable(lang: SupportedLanguage): boolean {
  if (lang === 'en') return true;
  return indexableHubSet.has(lang);
}

export function isGuideFullyTranslated(slug: string, lang: SupportedLanguage): boolean {
  if (lang === 'en') return true;
  const override = guidesTranslations[lang]?.[slug];
  return Boolean(override?.isFullyTranslated && indexableGuideMap[lang]?.has(slug));
}

export function getGuideHubHreflangAlternates(): Array<{ lang: string; href: string }> {
  const langs: SupportedLanguage[] = ['en', ...(indexableLocales.hubs as SupportedLanguage[])];
  if (langs.length <= 1) return [];
  return [
    ...langs.map((l) => ({
      lang: l,
      href: l === 'en'
        ? 'https://lankawayfinder.tours/travel-guide/'
        : `https://lankawayfinder.tours/${l}/travel-guide/`,
    })),
    { lang: 'x-default', href: 'https://lankawayfinder.tours/travel-guide/' },
  ];
}

export function getGuideHreflangAlternates(slug: string): Array<{ lang: string; href: string }> {
  const langs: SupportedLanguage[] = ['en'];
  for (const [lang, slugSet] of Object.entries(indexableGuideMap)) {
    const l = lang as SupportedLanguage;
    if (slugSet.has(slug) && guidesTranslations[l]?.[slug]?.isFullyTranslated) {
      langs.push(l);
    }
  }
  if (langs.length <= 1) return [];
  return [
    ...langs.map((l) => ({
      lang: l,
      href: l === 'en'
        ? `https://lankawayfinder.tours/travel-guide/${slug}/`
        : `https://lankawayfinder.tours/${l}/travel-guide/${slug}/`,
    })),
    { lang: 'x-default', href: `https://lankawayfinder.tours/travel-guide/${slug}/` },
  ];
}

export function getLocalizedGuide(guide: GuideData, lang: SupportedLanguage): GuideData {
  if (lang === 'en') return guide;
  const langOverrides = guidesTranslations[lang];
  const override = langOverrides ? langOverrides[guide.slug] : undefined;
  if (!override) return guide;

  return {
    ...guide,
    title: override.title || guide.title,
    seoTitle: override.seoTitle || guide.seoTitle,
    seoDescription: override.seoDescription || guide.seoDescription,
    quickAnswer: override.quickAnswer || guide.quickAnswer,
    headline: override.headline || guide.headline,
    category: override.category || guide.category,
    readTime: override.readTime || guide.readTime,
    imageAlt: override.imageAlt || guide.imageAlt,
    summary: override.summary || guide.summary,
    verifiedProof: {
      ...guide.verifiedProof,
      ...(override.verifiedProof || {}),
    },
    keyTakeaways: override.keyTakeaways || guide.keyTakeaways,
    officialBaseline: override.officialBaseline || guide.officialBaseline,
    sections: override.sections || guide.sections,
    faqs: override.faqs || guide.faqs,
    affiliateCta: {
      ...guide.affiliateCta,
      ...(override.affiliateCta || {}),
    },
  };
}
