/**
 * Reading a search sentence without a language model.
 *
 * This is not a fallback in the apologetic sense. With the default provider it
 * is *the* parser, and the product has to be demonstrable on it, so it is
 * written to handle the things people actually type in the three languages the
 * product speaks: a price ceiling, a room count, a floor area, a district, a
 * floor preference, a lift, a parking space, a state of repair.
 *
 * Three principles keep it honest.
 *
 * It never guesses. A phrase that matches no rule goes into `unmapped` and is
 * shown to the reader, because a filter nobody asked for is worse than a filter
 * that is missing.
 *
 * It reads numbers the way they are written. "60 million", "60 млн", "60 մլն"
 * and "60000000" are the same ceiling, and a bare "60" next to a price word is
 * assumed to be millions because nobody is looking for a sixty-dram flat.
 *
 * It works on words, not on substrings. Matching "avan" inside "Nor Nork
 * avenue" would be worse than not matching it at all.
 */
import {
  BUILDING_TYPES,
  type BuildingType,
  type Condition,
  type ParsedFilters,
} from '@smartestate/contracts';

export interface DistrictVocabulary {
  slug: string;
  /** Every spelling that should resolve to this district, lower-cased. */
  names: readonly string[];
}

export interface RuleParseResult {
  filters: ParsedFilters;
  unmapped: string[];
}

/** Digits, letters of any script, and the separators that appear inside numbers. */
const TOKEN = /[\p{L}\p{N}]+(?:[.,]\p{N}+)*/gu;

/*
 * The vocabulary.
 *
 * Russian and Armenian inflect, so most entries are a stem followed by any
 * ending: "лифт", "лифта" and "лифтом" are one word here, as are "վերելակ" and
 * "վերելակով". A stem is only left open where nothing unrelated starts the same
 * way; "հարկ" (floor) lists its endings because "հարկավոր" means "necessary".
 */
const MILLION = /^(?:m|mln|mil|millions?|млн|миллион\p{L}*|мио|մլն\p{L}*|միլիոն\p{L}*)$/u;
const THOUSAND = /^(?:k|thousands?|тыс|тысяч\p{L}*|հազ|հազար\p{L}*)$/u;
const PRICE =
  /^(?:price|budget|amd|drams?|цен[аыеу]|ценой|бюджет\p{L}*|драм\p{L}*|գին\p{L}*|գն(?:ի|ով|ից)|դրամ\p{L}*|բյուջե\p{L}*)$/u;
const FOREIGN_CURRENCY =
  /^(?:usd|dollars?|eur|euros?|rub|rubles?|доллар\p{L}*|евро|руб\p{L}*|դոլար\p{L}*|եվրո)$/u;
const FOREIGN_SYMBOL = /[$€₽£]/u;
const ROOM = /^(?:rooms?|roomed|bedrooms?|комн|комнат\p{L}*|սենյակ\p{L}*|սենյականոց\p{L}*)$/u;
const AREA =
  /^(?:m2|m²|sqm|sq|square|area|met(?:er|re)s?|м|м2|м²|кв|квм|квадратн\p{L}*|метр\p{L}*|площад\p{L}*|քմ\p{L}*|ք|մ2|մ²|քառակուսի|մակերես\p{L}*)$/u;
const FLOOR = /^(?:floors?|этаж\p{L}*|հարկ(?:ը|ի|ում|ից|եր\p{L}*)?)$/u;
const GROUND = /^(?:ground|first|перв\p{L}*|առաջին\p{L}*)$/u;
const TOP = /^(?:top|last|последн\p{L}*|վերջին\p{L}*)$/u;
const ELEVATOR = /^(?:lifts?|elevators?|лифт\p{L}*|վերելակ\p{L}*)$/u;
const PARKING =
  /^(?:parking|garages?|парков\p{L}*|паркинг\p{L}*|гараж\p{L}*|(?:ավտո)?կայանատեղ\p{L}*|ավտոտնակ\p{L}*)$/u;
const NEGATION =
  /^(?:not|no|without|except|excluding|avoid|не|ни|без|кроме|исключая|ոչ|առանց|բացի)$/u;

/** Words that make the number beside them an upper limit. */
const UPPER_BOUND =
  /^(?:under|below|max|maximum|up|upto|less|cheaper|smaller|most|до|макс|максимум|меньше|менее|дешевле|ниже|մինչև|առավելագույն\p{L}*|մաքսիմում|ցածր|պակաս|էժան|քիչ)$/u;
/** Words that make the number beside them a lower limit. */
const LOWER_BOUND =
  /^(?:from|above|over|min|minimum|least|more|larger|bigger|starting|от|мин|минимум|больше|более|свыше|выше|дороже|սկսած|նվազագույն\p{L}*|առնվազն|ամենաքիչը|բարձր|ավել|ավելի|մեծ|թանկ)$/u;
/** Directly before a bound word these reverse it: "не больше", "no more than", "ոչ ավելի". */
const REVERSAL = /^(?:not|no|не|ոչ)$/u;

/** Armenian's ablative: "60 միլիոնից" is "from 60 million" unless a comparison follows. */
const ABLATIVE = 'ից';

/** Words that open a range: "between 40 and 60", "от 40 до 60". */
const RANGE_OPENER = /^(?:between|from|от|с|между)$/u;
/** Joins two numbers by itself. */
const RANGE_JOIN = /^to$/u;
/** Joins two numbers only once something has opened the range. */
const RANGE_JOIN_IF_OPENED = /^(?:and|и|до|по|և|մինչև)$/u;
/** Alternatives, which make sense as a range for a room count and nothing else. */
const RANGE_ALTERNATIVE = /^(?:or|или|կամ)$/u;

/** Number words that appear beside a room word. */
const NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ['one', 1],
  ['two', 2],
  ['three', 3],
  ['four', 4],
  ['five', 5],
  ['одна', 1],
  ['одну', 1],
  ['одно', 1],
  ['две', 2],
  ['двух', 2],
  ['три', 3],
  ['трех', 3],
  ['трёх', 3],
  ['четыре', 4],
  ['четырех', 4],
  ['четырёх', 4],
  ['пять', 5],
  ['մեկ', 1],
  ['երկու', 2],
  ['երեք', 3],
  ['չորս', 4],
  ['հինգ', 5],
]);

/** One word that carries both the number and the rooms. */
const ROOM_COMPOUNDS: readonly (readonly [RegExp, number])[] = [
  [/^(?:однокомнатн|однушк)\p{L}*$/u, 1],
  [/^(?:двухкомнатн|двушк)\p{L}*$/u, 2],
  [/^(?:тр[её]хкомнатн|тр[её]шк)\p{L}*$/u, 3],
  [/^четыр[её]хкомнатн\p{L}*$/u, 4],
  [/^пятикомнатн\p{L}*$/u, 5],
  [/^(?:մի|մեկ)ա?սենյա\p{L}*$/u, 1],
  [/^երկ(?:ու)?սենյա\p{L}*$/u, 2],
  [/^(?:եռա|երեք)սենյա\p{L}*$/u, 3],
  [/^(?:քառա|չորս)սենյա\p{L}*$/u, 4],
  [/^(?:հնգա|հինգ)սենյա\p{L}*$/u, 5],
];

const RENOVATION =
  /^(?:renovat\p{L}*|refurbish\p{L}*|repair\p{L}*|ремонт\p{L}*|отремонтир\p{L}*|վերանորոգ\p{L}*|նորոգ\p{L}*)$/u;
const EURO_RENOVATION = /^(?:евроремонт\p{L}*|եվրովերանորոգ\p{L}*)$/u;
const EUROPEAN = /^(?:euro|european|европейск\p{L}*|եվրոպական)$/u;
const UNRENOVATED = /^(?:unrenovated|неотремонтир\p{L}*|չվերանորոգ\p{L}*)$/u;
const DESIGNER = /^(?:design|designer|дизайн\p{L}*|դիզայն\p{L}*)$/u;
const DATED = /^(?:old|dated|стар\p{L}*|հին)$/u;
const NEEDED_BEFORE = /^(?:needs?|needing|requires?|requiring|требу\p{L}*|нуж\p{L}*|под)$/u;
const NEEDED_AFTER = /^(?:needed|required|կարիք\p{L}*|պահանջ\p{L}*)$/u;
/** "Repair" on its own says nothing about the state a flat is in. */
const BARE_REPAIR = /^repairs?$/u;
const GOOD = /^(?:good|great|excellent|хорош\p{L}*|отличн\p{L}*|լավ|գերազանց)$/u;
const STATE = /^(?:condition|shape|repair|состояни\p{L}*|վիճակ\p{L}*)$/u;

const NEW = /^(?:new|newly|нов(?:ый|ом|ая|ой|ую|ого)|նոր)$/u;
const BUILDING_NOUN =
  /^(?:buil[dt]|builds?|buildings?|construction|development|house|home|flat|apartment|дом\p{L}*|здани\p{L}*|շենք\p{L}*)$/u;
const BUILDING_WORDS: readonly (readonly [RegExp, BuildingType])[] = [
  [/^(?:newbuilds?|новостро\p{L}*|նորակառույց\p{L}*)$/u, 'NEW_BUILD'],
  [/^(?:monolith\p{L}*|монолит\p{L}*|մոնոլիտ\p{L}*)$/u, 'MONOLITH'],
  [/^(?:stone|каменн\p{L}*|քարե\p{L}*)$/u, 'STONE'],
  [/^(?:panel|панел\p{L}*|պանել\p{L}*)$/u, 'PANEL'],
  [/^(?:khrush\p{L}*|хрущ\p{L}*|խրուշչով\p{L}*)$/u, 'KHRUSHCHYOVKA'],
  [/^(?:stalin\p{L}*|сталин\p{L}*|ստալին\p{L}*)$/u, 'STALINKA'],
];

/** What a negation may reach across: "not on the ground or the top floor". */
const NEGATION_PASSES =
  /^(?:a|an|the|any|on|in|of|or|and|в|на|и|или|ни|և|ու|կամ|st|й|ый|м|ом|ին)$/u;

/** Words that carry no filter but are not worth reporting as misunderstood. */
const NOISE =
  /^(?:the|with|for|and|want|need|looking|find|buy|that|has|have|having|than|flats?|apartments?|houses?|homes?|buildings?|или|для|квартир\p{L}*|ищу|хочу|купить|нуж(?:на|ен|но)|чем|дом|доме|дома|կամ|բնակարան\p{L}*|շենք\p{L}*|փնտրում|ուզում|գնել|պետք|ունի|ունեցող|քան)$/u;

interface Token {
  text: string;
  /** The numeric value when the token is a number, otherwise undefined. */
  value: number | undefined;
  used: boolean;
  /** Whatever stood between this token and the previous one: spaces, a dash, a comma. */
  before: string;
  after: string;
  /** Text to admit to not understanding, for a phrase claimed only to keep it from a filter. */
  report?: string;
}

/**
 * Parses a sentence into filters.
 *
 * `districts` carries the names to match against; they come from the database
 * rather than a constant, so a new district is searchable the moment it is
 * seeded.
 */
export function parseWithRules(
  query: string,
  districts: readonly DistrictVocabulary[],
): RuleParseResult {
  const tokens = tokenise(query);
  const filters: ParsedFilters = {};

  // Order matters. A sentence like "двухкомнатная в Кентроне до 50 млн" has one
  // bound word, "до", and it belongs to the price rather than to the room count
  // three words earlier. Letting price and area claim their bound words first,
  // and skipping claimed ones afterwards, is what keeps "two-room" meaning
  // exactly two rather than at most two. Ranges go before all of them, because
  // "40-60 million" is one quantity and not two.
  matchDistricts(tokens, districts, filters);
  matchForeignPrices(tokens);
  matchRanges(tokens, filters);
  matchPrice(tokens, filters);
  matchArea(tokens, filters);
  matchRooms(tokens, filters);
  matchFloors(tokens, filters);
  matchFlags(tokens, filters);
  matchConditions(tokens, filters);
  matchBuildingTypes(tokens, filters);

  return { filters, unmapped: leftovers(tokens) };
}

/** A number written against its unit, as in "60m", "70m2", "80м²", "45млн". */
const NUMBER_WITH_UNIT = /^(\d+(?:[.,]\d+)?)(\p{L}+[\d²]*)$/u;

/** "60 000 000", with ordinary or non-breaking spaces between the groups. */
const SPACED_NUMBER = /(?<!\d)\d{1,3}(?:\s\d{3})*\s000(?!\d)/gu;

/** The tail of a Russian numeral, "2-х комнатная", which would separate it from its noun. */
const NUMERAL_TAIL = /^(?:х|ух|ех|ёх)$/u;

function tokenise(query: string): Token[] {
  const source = query
    .toLowerCase()
    // Armenian "և" is one letter that many keyboards write as two.
    .replaceAll('եւ', 'և')
    .replace(SPACED_NUMBER, (match) => match.replace(/\s/gu, ''));
  const tokens: Token[] = [];
  const push = (text: string, before: string): void => {
    const previous = tokens.at(-1);
    if (previous !== undefined) {
      previous.after = before;
      if (previous.value !== undefined && NUMERAL_TAIL.test(text)) {
        return;
      }
    }
    tokens.push({ text, value: toNumber(text), used: false, before, after: '' });
  };

  let end = 0;
  for (const match of source.matchAll(TOKEN)) {
    const [text] = match;
    const before = source.slice(end, match.index);
    end = match.index + text.length;
    // Letters and digits are one character class to the tokeniser, so "60m"
    // arrives as a single word and would never be read as a number. Splitting it
    // here is what makes "60m", "70m2" and "45млн" mean what they look like.
    const split = NUMBER_WITH_UNIT.exec(text);
    if (split?.[1] !== undefined && split[2] !== undefined) {
      push(split[1], before);
      push(split[2], '');
    } else {
      push(text, before);
    }
  }
  const last = tokens.at(-1);
  if (last !== undefined) {
    last.after = source.slice(end);
  }
  return tokens;
}

/** "60", "60.5", "1,200", "60.000.000" — groups of three are separators, not decimals. */
function toNumber(text: string): number | undefined {
  const normalised = /^\d{1,3}(?:\.\d{3}){2,}$/u.test(text)
    ? text.replaceAll('.', '')
    : text.replace(/,(?=\d{3}\b)/gu, '').replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/u.test(normalised)) {
    return undefined;
  }
  const value = Number(normalised);
  return Number.isFinite(value) ? value : undefined;
}

/** Whether a token is present and is one of these words. */
function is(token: Token | undefined, words: RegExp): token is Token {
  return token !== undefined && words.test(token.text);
}

function claim(...tokens: (Token | undefined)[]): void {
  for (const token of tokens) {
    if (token !== undefined) {
      token.used = true;
    }
  }
}

/** A comma or a stop: what follows is a new thought, and words do not reach across it. */
function breaksClause(token: Token | undefined): boolean {
  return token !== undefined && /[,;!?\n]/u.test(token.before);
}

/** Scale implied by a word: millions, thousands, or nothing. */
function scaleOf(token: Token | undefined): number | undefined {
  if (is(token, MILLION)) {
    return 1_000_000;
  }
  return is(token, THOUSAND) ? 1_000 : undefined;
}

/**
 * The negation that governs this word, if there is one.
 *
 * It has to come before the word and reach it: "lift, not the first floor" says
 * nothing against the lift. Reading the nearest "not" in either direction turned
 * that sentence into its opposite, and hid every flat that had a lift.
 */
function negationOf(tokens: Token[], index: number, across?: RegExp): Token | undefined {
  for (let at = index; at > 0; at -= 1) {
    if (breaksClause(tokens[at])) {
      return undefined;
    }
    const candidate = tokens[at - 1];
    if (is(candidate, NEGATION)) {
      return candidate;
    }
    if (!is(candidate, NEGATION_PASSES) && !(across !== undefined && is(candidate, across))) {
      return undefined;
    }
  }
  return undefined;
}

type Bound = 'upper' | 'lower';

function readBound(tokens: Token[], index: number): Bound | undefined {
  const token = tokens[index];
  if (token === undefined || token.used) {
    return undefined;
  }
  // "ավելի ցածր" is "lower": the first word only intensifies the second.
  if (token.text === 'ավելի') {
    const next = tokens[index + 1];
    if (is(next, UPPER_BOUND) || is(next, LOWER_BOUND)) {
      return undefined;
    }
  }
  const upper = is(token, UPPER_BOUND);
  if (!upper && !is(token, LOWER_BOUND)) {
    return undefined;
  }
  claim(token);
  const previous = tokens[index - 1];
  const reversed = is(previous, REVERSAL) && !breaksClause(token);
  if (reversed) {
    claim(previous);
  }
  return upper === reversed ? 'lower' : 'upper';
}

/** Whether a number follows closely enough that a bound word here belongs to it. */
function leadsToNumber(tokens: Token[], index: number): boolean {
  for (let offset = 1; offset <= 2; offset += 1) {
    const next = tokens[index + offset];
    if (next === undefined || breaksClause(next)) {
      return false;
    }
    if (next.value !== undefined) {
      return true;
    }
  }
  return false;
}

/**
 * Whether an upper or lower bound was signalled near this number.
 *
 * Both directions, because the three languages disagree about where the word
 * goes: English and Russian put it before ("under 60", "до 60"), Armenian may
 * put it after ("60 միլիոնից ցածր").
 *
 * A word already claimed by another quantity is skipped, and a scan stops at
 * another number or at the end of the clause, because a bound word beyond either
 * belongs elsewhere. Without those rules a single "under" in a long sentence
 * would bind to everything in it.
 */
function boundAround(tokens: Token[], index: number): Bound | undefined {
  for (let offset = 1; offset <= 3; offset += 1) {
    const candidate = tokens[index - offset];
    if (
      candidate === undefined ||
      candidate.value !== undefined ||
      breaksClause(tokens[index - offset + 1])
    ) {
      break;
    }
    const bound = readBound(tokens, index - offset);
    if (bound !== undefined) {
      return bound;
    }
  }

  let ablative = false;
  for (let offset = 1; offset <= 3; offset += 1) {
    const candidate = tokens[index + offset];
    if (candidate === undefined || candidate.value !== undefined || breaksClause(candidate)) {
      break;
    }
    // "60 million at least 3 rooms": the bound belongs to the rooms. A word
    // comparing against an ablative looks back instead, whatever comes next.
    if (ablative || !leadsToNumber(tokens, index + offset)) {
      const bound = readBound(tokens, index + offset);
      if (bound !== undefined) {
        return bound;
      }
    }
    ablative ||= candidate.text.endsWith(ABLATIVE);
  }

  const suffix = tokens[index + 1];
  const afterScale = scaleOf(suffix) === undefined ? undefined : tokens[index + 2];
  return (suffix?.text.endsWith(ABLATIVE) === true && scaleOf(suffix) !== undefined) ||
    afterScale?.text === ABLATIVE
    ? 'lower'
    : undefined;
}

/**
 * Districts first, because a district name may contain a word another rule
 * would otherwise claim, and multi-word names have to be matched before the
 * sentence is picked apart.
 */
function matchDistricts(
  tokens: Token[],
  districts: readonly DistrictVocabulary[],
  filters: ParsedFilters,
): void {
  const found = new Set<string>();
  // Longest names first, so "nor nork" wins over a district merely called "nor".
  const entries = districts
    .flatMap((district) => district.names.map((name) => ({ slug: district.slug, name })))
    .map((entry) => ({ ...entry, words: entry.name.toLowerCase().match(TOKEN) ?? [] }))
    .filter((entry) => entry.words.length > 0)
    .sort((a, b) => b.words.length - a.words.length);

  for (const entry of entries) {
    for (let index = 0; index + entry.words.length <= tokens.length; index += 1) {
      const window = tokens.slice(index, index + entry.words.length);
      if (window.some((token) => token.used)) {
        continue;
      }
      if (
        window.every((token, offset) => matchesName(token.text, entry.words, offset)) &&
        // "Not in Avan" has no filter to become. Left unclaimed, it is reported.
        negationOf(tokens, index) === undefined
      ) {
        claim(...window);
        found.add(entry.slug);
      }
    }
  }
  if (found.size > 0) {
    filters.districts = [...found];
  }
}

/**
 * Longest a case ending may be. Armenian's locative is two characters
 * ("Արաբկիրում"), Russian's prepositional one ("в Кентроне"); four leaves room
 * without letting a name swallow an unrelated word.
 */
const MAX_CASE_ENDING = 4;

/** Shortest name that may take any ending, so "нор" cannot match "норка". */
const MIN_INFLECTABLE_NAME = 5;

/** The endings a shorter name may take: "в Аване", "Ավանում", "Նոր Նորքում". */
const CASE_ENDING = /^(?:а|у|е|ом|ում|ի|ից|ով|ը|ն|ին)$/u;

/** Russian names in -а or -я change their last letter: "в Малатии-Себастии". */
const FEMININE_ENDING = /^(?:и|ы|е|у|ю|ей|ой)$/u;

/**
 * Whether a token is this word of a district name, allowing for inflection.
 *
 * Armenian and Russian put the case on the noun: "Arabkir" becomes
 * "Արաբկիրում" for "in Arabkir", and "Кентрон" becomes "Кентроне". Requiring an
 * exact match would mean the parser only understood place names in the
 * nominative, which is not how anyone writes a search.
 *
 * Only a name written in a script that inflects may carry an ending. The Latin
 * spellings in this dataset are transliterations used as-is, and allowing them a
 * loose match would let "Avan" claim "avenue".
 */
function matchesName(token: string, words: readonly string[], offset: number): boolean {
  const word = words[offset];
  if (word === undefined) {
    return false;
  }
  if (token === word) {
    return true;
  }
  // Outside printable ASCII means Armenian or Russian here, and both inflect.
  if (!/[^\x20-\x7e]/u.test(word)) {
    return false;
  }
  if (/[ая]$/u.test(word) && token.startsWith(word.slice(0, -1))) {
    return FEMININE_ENDING.test(token.slice(word.length - 1));
  }
  if (offset !== words.length - 1 || !token.startsWith(word)) {
    return false;
  }
  const ending = token.slice(word.length);
  return word.length >= MIN_INFLECTABLE_NAME
    ? ending.length <= MAX_CASE_ENDING
    : CASE_ENDING.test(ending);
}

/**
 * Sums in another currency, set aside.
 *
 * The filter is in dram and there is no exchange rate here. Reading "$100k" as a
 * hundred thousand dram would find nothing and look like an empty market, so the
 * sum is reported as not understood instead.
 */
function matchForeignPrices(tokens: Token[]): void {
  tokens.forEach((token, index) => {
    if (token.value === undefined || token.used) {
      return;
    }
    const scale = scaleOf(tokens[index + 1]) === undefined ? undefined : tokens[index + 1];
    const last = scale ?? token;
    const next = tokens[index + (scale === undefined ? 1 : 2)];
    const word =
      is(next, FOREIGN_CURRENCY) && !is(tokens[index + 3], RENOVATION) ? next : undefined;
    const symbol = FOREIGN_SYMBOL.exec(token.before) ?? FOREIGN_SYMBOL.exec(last.after);
    if (word === undefined && symbol === null) {
      return;
    }
    claim(token, scale, word);
    const amount = scale === undefined ? token.text : `${token.text} ${scale.text}`;
    token.report = `${amount} ${word?.text ?? symbol?.[0] ?? ''}`.trim();
  });
}

/** The two ends of a range, once the words between them have been read. */
interface NumberPair {
  low: number;
  high: number;
  highIndex: number;
  /** "2 or 3", which is a range of rooms but not of anything else. */
  alternative: boolean;
  lowScale: number | undefined;
}

function pairFrom(tokens: Token[], index: number): NumberPair | undefined {
  const first = tokens[index];
  if (first?.value === undefined || first.used) {
    return undefined;
  }
  const opened = is(tokens[index - 1], RANGE_OPENER);
  const lowScale = scaleOf(tokens[index + 1]);
  let ablative = lowScale !== undefined && (tokens[index + 1]?.text.endsWith(ABLATIVE) ?? false);
  let joined = false;
  let alternative = false;

  let at = index + (lowScale === undefined ? 1 : 2);
  for (; tokens[at] !== undefined && tokens[at]?.value === undefined; at += 1) {
    const word = tokens[at];
    if (word === undefined || breaksClause(word)) {
      return undefined;
    }
    if (word.text === ABLATIVE) {
      ablative = true;
    } else if (is(word, RANGE_ALTERNATIVE)) {
      alternative = true;
    } else if (is(word, RANGE_JOIN) || (is(word, RANGE_JOIN_IF_OPENED) && (opened || ablative))) {
      joined = true;
    } else {
      return undefined;
    }
  }

  const second = tokens[at];
  if (second?.value === undefined || second.used || breaksClause(second)) {
    return undefined;
  }
  joined ||= ablative || /^\s*[-–—]\s*$/u.test(second.before);
  return joined || alternative
    ? { low: first.value, high: second.value, highIndex: at, alternative: !joined, lowScale }
    : undefined;
}

/**
 * "40-60 million", "от 40 до 60 млн", "2 or 3 rooms", "40-ից 60 միլիոն".
 *
 * What kind of quantity it is comes from the word after the second number, which
 * is where all three languages put the unit. A pair with no recognisable unit is
 * left alone.
 */
function matchRanges(tokens: Token[], filters: ParsedFilters): void {
  tokens.forEach((_, index) => {
    const pair = pairFrom(tokens, index);
    if (pair === undefined) {
      return;
    }
    const { low, high, highIndex } = pair;
    const unit = tokens[highIndex + 1];
    const claimPair = (): void => {
      claim(...tokens.slice(index, highIndex + 1), unit);
      if (is(tokens[index - 1], RANGE_OPENER)) {
        claim(tokens[index - 1]);
      }
    };

    if (is(unit, ROOM)) {
      if (isRoomCount(low) && isRoomCount(high) && low < high) {
        claimPair();
        filters.roomsMin = low;
        filters.roomsMax = high;
      }
      return;
    }
    if (pair.alternative) {
      return;
    }
    if (is(unit, AREA)) {
      if (isPlausibleArea(low) && isPlausibleArea(high) && low < high) {
        claimPair();
        claimAreaWords(tokens, highIndex + 1);
        filters.areaMin = low;
        filters.areaMax = high;
      }
      return;
    }
    const highScale = scaleOf(unit);
    const from = low * (pair.lowScale ?? highScale ?? 1);
    const to = high * (highScale ?? pair.lowScale ?? 1);
    if (to >= 1_000_000 && from < to) {
      const priceWord = tokens[highIndex + (highScale === undefined ? 1 : 2)];
      claim(...tokens.slice(index, highIndex + 1));
      if (highScale !== undefined) {
        claim(unit);
      }
      if (is(priceWord, PRICE)) {
        claim(priceWord);
      }
      if (is(tokens[index - 1], RANGE_OPENER)) {
        claim(tokens[index - 1]);
      }
      filters.priceMin = Math.round(from);
      filters.priceMax = Math.round(to);
    }
  });
}

/** Below this, a bare number beside a price word is read as millions of dram. */
const LARGEST_BARE_MILLIONS = 1_000;
/** And from this: "budget 2" is more likely to be about something else. */
const SMALLEST_BARE_MILLIONS = 5;

/**
 * Prices, before rooms and area take their numbers.
 *
 * A number with a scale word, or next to a price word, or simply large, is a
 * price. The "simply large" rule is what makes "under 60 million" and
 * "60000000" both work without the writer having to say "price".
 */
function matchPrice(tokens: Token[], filters: ParsedFilters): void {
  tokens.forEach((token, index) => {
    if (token.used || token.value === undefined) {
      return;
    }
    const next = tokens[index + 1];
    // The number already has a unit, however close a price word stands.
    if (is(next, ROOM) || is(next, AREA) || is(next, FLOOR)) {
      return;
    }
    const scale = scaleOf(next);
    const priceWord = [tokens[index - 1], next, tokens[index - 2], tokens[index + 2]].find(
      (candidate) => is(candidate, PRICE) && !candidate.used,
    );
    let amount = token.value * (scale ?? 1);
    if (scale === undefined && amount < 1_000_000) {
      if (priceWord === undefined || amount < SMALLEST_BARE_MILLIONS) {
        return;
      }
      if (amount < LARGEST_BARE_MILLIONS) {
        amount *= 1_000_000;
      }
    }

    claim(token, priceWord);
    if (scale !== undefined) {
      claim(next);
    }
    if (boundAround(tokens, index) === 'lower') {
      filters.priceMin = Math.round(amount);
    } else {
      // Unqualified, a budget is a ceiling: "60 million" means at most.
      filters.priceMax = Math.round(amount);
    }
  });
}

function isPlausibleArea(value: number): boolean {
  return value >= 10 && value <= 500;
}

/** "80 square metres" and "80 кв. м" spell the unit in two words. */
function claimAreaWords(tokens: Token[], from: number): void {
  for (let at = from; is(tokens[at], AREA); at += 1) {
    claim(tokens[at]);
  }
}

function matchArea(tokens: Token[], filters: ParsedFilters): void {
  tokens.forEach((token, index) => {
    if (token.used || token.value === undefined || !isPlausibleArea(token.value)) {
      return;
    }
    const next = tokens[index + 1];
    const previous = tokens[index - 1];
    const word = is(next, AREA) ? next : previous;
    if (!is(word, AREA) || word.used) {
      return;
    }
    claim(token);
    if (is(previous, AREA)) {
      claim(previous);
    }
    claimAreaWords(tokens, index + 1);
    if (boundAround(tokens, index) === 'upper') {
      filters.areaMax = token.value;
    } else {
      // "70 m²" almost always means at least seventy.
      filters.areaMin = token.value;
    }
  });
}

function isRoomCount(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 10;
}

function matchRooms(tokens: Token[], filters: ParsedFilters): void {
  tokens.forEach((token, index) => {
    if (token.used) {
      return;
    }
    // "двухкомнатную", "երկսենյականոց"
    const compound = ROOM_COMPOUNDS.find(([word]) => word.test(token.text))?.[1];
    if (compound !== undefined) {
      claim(token);
      applyRooms(tokens, index, filters, compound);
      return;
    }
    // "2 rooms", "2-комнатная", "two-room", "երեք սենյականոց"
    const rooms = token.value ?? NUMBER_WORDS.get(token.text);
    if (rooms === undefined || !isRoomCount(rooms)) {
      return;
    }
    const word = [tokens[index + 1], tokens[index - 1]].find(
      (candidate) => is(candidate, ROOM) && !candidate.used,
    );
    if (word !== undefined) {
      claim(token, word);
      applyRooms(tokens, index, filters, rooms);
    }
  });
}

function applyRooms(tokens: Token[], index: number, filters: ParsedFilters, rooms: number): void {
  const bound = boundAround(tokens, index);
  if (bound === 'upper') {
    filters.roomsMax = rooms;
    return;
  }
  if (bound === 'lower') {
    filters.roomsMin = rooms;
    return;
  }
  // A plain "2-room" means exactly two, not two or more.
  filters.roomsMin = rooms;
  filters.roomsMax = rooms;
}

/**
 * "not the ground floor", "не первый и не последний этаж", "բացի վերջին հարկից".
 *
 * Only the negated forms are acted on. Someone who says "first floor" without a
 * negation is expressing a preference the filters cannot represent, and turning
 * it into an exclusion would be the opposite of what they asked.
 */
function matchFloors(tokens: Token[], filters: ParsedFilters): void {
  const between = new RegExp(`${GROUND.source}|${TOP.source}|${FLOOR.source}`, 'u');
  tokens.forEach((token, index) => {
    if (token.used) {
      return;
    }
    const ground = token.value === 1 || is(token, GROUND);
    if (!ground && !is(token, TOP)) {
      return;
    }
    const floor = tokens
      .slice(Math.max(0, index - 3), index + 6)
      .find((candidate) => is(candidate, FLOOR));
    const negation = negationOf(tokens, index, between);
    if (floor === undefined || negation === undefined) {
      return;
    }
    claim(token, floor, negation);
    if (ground) {
      filters.excludeGroundFloor = true;
    } else {
      filters.excludeTopFloor = true;
    }
  });
}

function matchFlags(tokens: Token[], filters: ParsedFilters): void {
  const either = new RegExp(`${ELEVATOR.source}|${PARKING.source}`, 'u');
  tokens.forEach((token, index) => {
    if (token.used || !is(token, either)) {
      return;
    }
    const negation = negationOf(tokens, index, either);
    claim(token, negation);
    if (is(token, ELEVATOR)) {
      filters.hasElevator = negation === undefined;
    } else {
      filters.hasParking = negation === undefined;
    }
  });
}

/**
 * The state of repair, which is said in phrases rather than words.
 *
 * "Renovated", "needs renovation" and "dated renovation" share a noun and mean
 * three different things, so the words around it decide.
 */
function matchConditions(tokens: Token[], filters: ParsedFilters): void {
  const conditions = new Set<Condition>();
  tokens.forEach((token, index) => {
    if (token.used) {
      return;
    }
    const previous = breaksClause(token) ? undefined : tokens[index - 1];
    const next = breaksClause(tokens[index + 1]) ? undefined : tokens[index + 1];
    const isBareRepair = is(token, BARE_REPAIR);
    const isCosmetic = previous?.text.startsWith('космет') ?? false;
    const add = (condition: Condition, ...phrase: (Token | undefined)[]): void => {
      claim(token, ...phrase);
      conditions.add(condition);
    };

    if (is(token, GOOD)) {
      const state = [next, previous].find((candidate) => is(candidate, STATE));
      if (state !== undefined) {
        add('GOOD', state);
      }
      return;
    }
    if (is(token, UNRENOVATED)) {
      add('NEEDS_REPAIR');
      return;
    }
    const negation = negationOf(tokens, index);
    if (is(token, DESIGNER)) {
      if (negation === undefined) {
        add('DESIGNER', is(next, RENOVATION) ? next : undefined);
      }
      return;
    }
    if (is(token, EURO_RENOVATION) || is(token, EUROPEAN)) {
      if (negation === undefined) {
        add('EURO_RENOVATION', is(next, RENOVATION) ? next : undefined);
      }
      return;
    }
    if (!is(token, RENOVATION)) {
      return;
    }
    const needed =
      negation ??
      [previous, tokens[index - 2]].find((candidate) => is(candidate, NEEDED_BEFORE)) ??
      (is(next, NEEDED_AFTER) ? next : undefined);
    if (needed !== undefined) {
      add('NEEDS_REPAIR', needed);
    } else if (is(previous, DATED)) {
      add('OLD_RENOVATION', previous);
    } else if (!isBareRepair && !isCosmetic) {
      // "Newly renovated" is about the renovation, not about a new building.
      add('EURO_RENOVATION', is(previous, NEW) ? previous : undefined);
    }
  });
  if (conditions.size > 0) {
    filters.conditions = [...conditions];
  }
}

function matchBuildingTypes(tokens: Token[], filters: ParsedFilters): void {
  const wanted = new Set<BuildingType>();
  const refused = new Set<BuildingType>();
  tokens.forEach((token, index) => {
    if (token.used) {
      return;
    }
    let type = BUILDING_WORDS.find(([word]) => word.test(token.text))?.[1];
    const noun = tokens[index + 1];
    if (type === undefined && is(token, NEW) && is(noun, BUILDING_NOUN)) {
      type = 'NEW_BUILD';
      claim(noun);
    }
    if (type === undefined) {
      return;
    }
    const negation = negationOf(tokens, index);
    claim(token, negation);
    (negation === undefined ? wanted : refused).add(type);
  });
  if (wanted.size > 0) {
    filters.buildingTypes = [...wanted];
  } else if (refused.size > 0) {
    // "Not a panel building" is every other kind, which the filter can say.
    filters.buildingTypes = BUILDING_TYPES.filter((type) => !refused.has(type));
  }
}

/**
 * Words that matched nothing and are worth admitting to.
 *
 * Filler is dropped, because reporting "the" as misunderstood would bury the one
 * word that matters. At most ten, because a wall of them is not feedback.
 */
function leftovers(tokens: Token[]): string[] {
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.report !== undefined) {
      seen.add(token.report);
    } else if (!token.used && token.text.length >= 3 && !NOISE.test(token.text)) {
      seen.add(token.text);
    }
  }
  return [...seen].slice(0, 10);
}
