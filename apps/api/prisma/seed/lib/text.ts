/**
 * Templated listing titles and descriptions in Armenian, Russian and English.
 *
 * The texts are generated from structured attributes, so every sentence is
 * backed by a database column — nothing is invented. They also give the
 * multilingual embedding model (Phase 7/8) realistic, parallel corpora.
 */
import type {
  BuildingType,
  Condition,
  HeatingType,
  Locale,
} from '../../../src/generated/prisma/enums.js';
import type { Street } from '../data/streets.js';

export interface LocalizedText {
  title: string;
  description: string;
}

export interface ListingTextInput {
  rooms: number;
  totalArea: number;
  floor: number;
  totalFloors: number;
  buildingType: BuildingType;
  constructionYear: number;
  condition: Condition;
  heating: HeatingType;
  ceilingHeight: number;
  hasElevator: boolean;
  balconyCount: number;
  hasParking: boolean;
  hasStorage: boolean;
  priceNegotiable: boolean;
  docsVerified: boolean;
  district: { nameHy: string; nameRu: string; nameEn: string };
  street: Street;
  houseNumber: string;
}

type Vocabulary<K extends string> = Readonly<Record<K, Readonly<Record<'ru' | 'en', string>>>>;

const BUILDING_TYPE_LABEL: Vocabulary<BuildingType> = {
  STONE: { ru: 'каменный дом', en: 'stone building' },
  PANEL: { ru: 'панельный дом', en: 'panel building' },
  MONOLITH: { ru: 'монолитный дом', en: 'monolith building' },
  KHRUSHCHYOVKA: { ru: 'хрущёвка', en: 'Khrushchyovka-era building' },
  STALINKA: { ru: 'сталинка', en: 'Stalin-era building' },
  NEW_BUILD: { ru: 'новостройка', en: 'new build' },
};

const CONDITION_LABEL: Vocabulary<Condition> = {
  NEEDS_REPAIR: { ru: 'требует ремонта', en: 'needs renovation' },
  OLD_RENOVATION: { ru: 'старый ремонт', en: 'dated renovation' },
  GOOD: { ru: 'хорошее состояние', en: 'good condition' },
  EURO_RENOVATION: { ru: 'евроремонт', en: 'European-style renovation' },
  DESIGNER: {
    ru: 'дизайнерский ремонт',
    en: 'designer renovation',
  },
};

const HEATING_LABEL: Vocabulary<HeatingType> = {
  CENTRAL_GAS: { ru: 'центральное газовое', en: 'central gas' },
  INDIVIDUAL_GAS_BOILER: {
    ru: 'индивидуальный газовый котёл',
    en: 'individual gas boiler',
  },
  ELECTRIC: { ru: 'электрическое', en: 'electric' },
  NONE: { ru: 'отсутствует', en: 'none' },
};

/** The building as the owner of a floor: "9 հարկանի քարե շենքի 4-րդ հարկում". */
const ARMENIAN_BUILDING: Readonly<Record<BuildingType, string>> = {
  STONE: 'քարե շենքի',
  PANEL: 'պանելային շենքի',
  MONOLITH: 'մոնոլիտ շենքի',
  KHRUSHCHYOVKA: 'խրուշչովյան շենքի',
  STALINKA: 'ստալինյան շենքի',
  NEW_BUILD: 'նորակառույցի',
};

const ARMENIAN_CONDITION: Readonly<Record<Condition, string>> = {
  NEEDS_REPAIR: 'Բնակարանը վերանորոգման կարիք ունի։',
  OLD_RENOVATION: 'Բնակարանը վերանորոգված է, բայց վերանորոգումը հին է։',
  GOOD: 'Բնակարանը լավ վիճակում է։',
  EURO_RENOVATION: 'Բնակարանում արված է եվրովերանորոգում։',
  DESIGNER: 'Բնակարանում արված է դիզայներական վերանորոգում։',
};

const ARMENIAN_HEATING: Readonly<Record<HeatingType, string>> = {
  CENTRAL_GAS: 'ջեռուցումը՝ կենտրոնացված, գազով',
  INDIVIDUAL_GAS_BOILER: 'ջեռուցումը՝ անհատական գազի կաթսայով',
  ELECTRIC: 'ջեռուցումը՝ էլեկտրական',
  NONE: 'ջեռուցում չկա',
};

function formatArea(area: number): string {
  return Number.isInteger(area) ? String(area) : area.toFixed(1);
}

function formatCeiling(height: number): string {
  return height.toFixed(1);
}

/** Armenian ordinal suffix: 1-ին, otherwise -րդ. */
function armenianOrdinal(n: number): string {
  return n === 1 ? '1-ին' : `${String(n)}-րդ`;
}

function russianBalconies(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return `${String(count)} балкон`;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${String(count)} балкона`;
  }
  return `${String(count)} балконов`;
}

function englishBalconies(count: number): string {
  return count === 1 ? '1 balcony' : `${String(count)} balconies`;
}

/** "In Arabkir": a name ending in ա takes a յ before the ending, as in Սեբաստիայում. */
function armenianIn(place: string): string {
  return `${place}${place.endsWith('ա') ? 'յում' : 'ում'}`;
}

/** "ա, բ և գ". */
function armenianList(items: readonly string[]): string {
  return items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} և ${String(items.at(-1))}`;
}

/**
 * Written as sentences rather than as the labelled facts the other two use:
 * "Վիճակը՝ լավ վիճակ" is what a form says, not a person. The place is named
 * without "վարչական շրջան", because the catalogue holds whole towns as well.
 */
function buildArmenian(input: ListingTextInput): LocalizedText {
  const area = formatArea(input.totalArea);
  const sentences = [
    `Վաճառվում է ${String(input.rooms)} սենյականոց բնակարան ${armenianIn(input.district.nameHy)}՝ ${input.street.hy} փողոց ${input.houseNumber} հասցեում։`,
    `Մակերեսը ${area} քմ է։ Բնակարանը գտնվում է ${String(input.constructionYear)} թվականին կառուցված ${String(input.totalFloors)} հարկանի ${ARMENIAN_BUILDING[input.buildingType]} ${armenianOrdinal(input.floor)} հարկում։`,
    ARMENIAN_CONDITION[input.condition],
    `Առաստաղի բարձրությունը ${formatCeiling(input.ceilingHeight)} մ է, ${ARMENIAN_HEATING[input.heating]}։`,
  ];
  const amenities: string[] = [];
  if (input.hasElevator) {
    amenities.push('վերելակ');
  }
  if (input.balconyCount > 0) {
    amenities.push(
      input.balconyCount === 1 ? 'պատշգամբ' : `${String(input.balconyCount)} պատշգամբ`,
    );
  }
  if (input.hasParking) {
    amenities.push('ավտոկայանատեղի');
  }
  if (input.hasStorage) {
    amenities.push('պահեստ');
  }
  if (amenities.length > 0) {
    sentences.push(`Կա ${armenianList(amenities)}։`);
  }
  if (input.docsVerified) {
    sentences.push('Սեփականության փաստաթղթերը ստուգված են։');
  }
  if (input.priceNegotiable) {
    sentences.push('Գինը սակարկելի է։');
  }
  return {
    title: `${String(input.rooms)} սենյականոց բնակարան, ${input.district.nameHy}, ${area} քմ`,
    description: sentences.join(' '),
  };
}

function buildRussian(input: ListingTextInput): LocalizedText {
  const area = formatArea(input.totalArea);
  const sentences = [
    `Продаётся ${String(input.rooms)}-комнатная квартира в административном районе ${input.district.nameRu}, улица ${input.street.ru}, дом ${input.houseNumber}.`,
    `Общая площадь ${area} м², ${String(input.floor)} этаж ${String(input.totalFloors)}-этажного дома (${BUILDING_TYPE_LABEL[input.buildingType].ru}, ${String(input.constructionYear)} г.).`,
    `Состояние: ${CONDITION_LABEL[input.condition].ru}. Высота потолков ${formatCeiling(input.ceilingHeight)} м. Отопление: ${HEATING_LABEL[input.heating].ru}.`,
  ];
  const extras: string[] = [];
  if (input.hasElevator) {
    extras.push('Есть лифт.');
  }
  if (input.balconyCount > 0) {
    extras.push(`${russianBalconies(input.balconyCount)}.`);
  }
  if (input.hasParking) {
    extras.push('Парковочное место.');
  }
  if (input.hasStorage) {
    extras.push('Кладовая.');
  }
  if (input.docsVerified) {
    extras.push('Документы на собственность проверены.');
  }
  if (input.priceNegotiable) {
    extras.push('Цена договорная.');
  }
  return {
    title: `${String(input.rooms)}-комнатная квартира, ${input.district.nameRu}, ${area} м²`,
    description: [...sentences, extras.join(' ')].filter((s) => s.length > 0).join(' '),
  };
}

function buildEnglish(input: ListingTextInput): LocalizedText {
  const area = formatArea(input.totalArea);
  const sentences = [
    `For sale: ${String(input.rooms)}-room apartment in ${input.district.nameEn} district, ${input.street.en} Street ${input.houseNumber}.`,
    `Total area ${area} m², floor ${String(input.floor)} of ${String(input.totalFloors)}, ${BUILDING_TYPE_LABEL[input.buildingType].en} built in ${String(input.constructionYear)}.`,
    `Condition: ${CONDITION_LABEL[input.condition].en}. Ceiling height ${formatCeiling(input.ceilingHeight)} m. Heating: ${HEATING_LABEL[input.heating].en}.`,
  ];
  const extras: string[] = [];
  if (input.hasElevator) {
    extras.push('Elevator available.');
  }
  if (input.balconyCount > 0) {
    extras.push(`${englishBalconies(input.balconyCount)}.`);
  }
  if (input.hasParking) {
    extras.push('Parking space.');
  }
  if (input.hasStorage) {
    extras.push('Storage room.');
  }
  if (input.docsVerified) {
    extras.push('Ownership documents verified.');
  }
  if (input.priceNegotiable) {
    extras.push('Price negotiable.');
  }
  return {
    title: `${String(input.rooms)}-room apartment in ${input.district.nameEn}, ${area} m²`,
    description: [...sentences, extras.join(' ')].filter((s) => s.length > 0).join(' '),
  };
}

export function buildListingTexts(
  input: ListingTextInput,
): Readonly<Record<Locale, LocalizedText>> {
  return {
    hy: buildArmenian(input),
    ru: buildRussian(input),
    en: buildEnglish(input),
  };
}
