import '~/services/openapi/setup.js';

import { exit } from 'node:process';

import AnimeRepository from '~/repositories/anime.repository.js';
import { AnimeSearchService } from '~/services/Search.service.js';



interface IMeasurment {
  index: number
  obfuscationRate: number
  within: number
}



const snapshoots: {
  [x: string]: { started: number, ended?: number }
} = {};



const takeIn = (key: string) => snapshoots[key] = { started: +new Date() };
const takeOut = (key: string) => snapshoots[key].ended = +new Date();
const stdoutSnapshoots = () => Object.entries(snapshoots).forEach(([k, v]) => {
  console.log(`[${k}]: ${v.ended! - v.started}ms`);
});



const DROP_RATE = 0;
const REPLACE_RATE = 0.1;
const RUNS_COUNT = Number(process.argv.find(el => el.includes('--runs'))?.split('=')[1] ?? 20);



export async function main() {
  console.log(`=== MEASURING (${RUNS_COUNT} runs) ===`);

  takeIn('grab_total');

  const totalDocuments = await AnimeRepository.find({}, { project: { title_en: 1, title_ua: 1, title_ja: 1, title_synonims: 1 } });
  let totalKeys = 0;

  totalDocuments.forEach(el => {
    if (el.title_en) totalKeys += 1;
    if (el.title_ua) totalKeys += 1;
    if (el.title_ja) totalKeys += 1;

    totalKeys += el.title_synonims.length;
  });

  takeOut('grab_total');



  takeIn('grab_aggregate');

  const documents = await AnimeRepository._aggregate([
    {
      $match: {
        title_en: { $ne: null }
      },
    }, {
      $sample: { size: RUNS_COUNT }
    }
  ]);

  takeOut('grab_aggregate');



  takeIn('init_search');

  await AnimeSearchService.init();

  takeOut('init_search');

  const titles = documents.map(el => el.title_en) as string[];
  const avgFoundPosition: number[] = [];
  const avgTime: number[] = [];
  const avgObfuscation: number[] = [];



  for (const key in titles) {
    const startedAt = +new Date();

    const title = titles[key];
    const obfuscated = obfuscate(title, {
      dropRate: DROP_RATE,
      replaceRate: REPLACE_RATE
    });

    const results = await AnimeSearchService.search(obfuscated);
    const matchIndex = results.findIndex(el => el.title_en?.toLowerCase() === title?.toLowerCase() || el.title_synonims.includes(title.toLowerCase()));

    const within = +new Date() - startedAt;
    const obfuscation = obfuscationPercent(title, obfuscated);

    avgTime.push(within);
    avgObfuscation.push(obfuscation);

    if (matchIndex !== -1) avgFoundPosition.push(matchIndex);

    console.log(`[run:${String(+key + 1).padStart(3, '0')}]: ${matchIndex === -1 ? 'Not Found' : 'Found    '} (${obfuscation.toFixed(2).padStart(5, '0')}%) [${String(within).padStart(4, '_')}ms] ${title} > ${obfuscated}`);
  }

  console.log(`\n============== SUMMARY FOR ${RUNS_COUNT} RUNS ==============\n`);
  console.log(`Median search time: ${median(avgTime)}ms (${totalDocuments.length} documents, ${totalKeys} keys)`);
  console.log(`Median found position: ${median(avgFoundPosition)} (${percent(avgFoundPosition.length, documents.length)}% rate)`);
  console.log(`Median obfuscation rate: ${median(avgObfuscation)}%`);
  console.log(`Drop/Replace rates: ${DROP_RATE} / ${REPLACE_RATE}`);

  console.log('');
  stdoutSnapshoots();
  console.log(`\n============== SUMMARY FOR ${RUNS_COUNT} RUNS ==============\n`);

  exit(1);
}

main();



interface IObfuscateOptions {
  /** Chance (0-1) that a letter is dropped */
  dropRate?: number;
  /** Chance (0-1) that a letter is replaced with a random one */
  replaceRate?: number;
  /** Leave the first character untouched */
  keepFirst?: boolean;
  /** Pool of replacement letters */
  alphabet?: string;
  /** Custom RNG, e.g. a seeded one for reproducible output */
  random?: () => number;
}

function obfuscate(input: string, opts: IObfuscateOptions = {}): string {
  const {
    dropRate = 0.15,
    replaceRate = 0.15,
    keepFirst = true,
    alphabet = 'abcdefghijklmnopqrstuvwxyz',
    random = Math.random,
  } = opts;

  let out = '';

  Array.from(input).forEach((ch, i) => {
    // Keep spaces, digits, punctuation (and optionally the first char) as is
    if (!/\p{L}/u.test(ch) || (keepFirst && i === 0)) {
      out += ch;
      return;
    }

    const r = random();

    if (r < dropRate) return; // drop

    if (r < dropRate + replaceRate) {
      const rep = alphabet[Math.floor(random() * alphabet.length)];
      // Preserve the original letter's case
      out += ch === ch.toUpperCase() ? rep.toUpperCase() : rep;
      return;
    }

    out += ch;
  });

  return out;
}



function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}



/** Levenshtein edit distance (insert / delete / substitute, each cost 1) */
function levenshtein(a: string[], b: string[]): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,        // deletion
        curr[j - 1] + 1,    // insertion
        prev[j - 1] + cost, // substitution
      );
    }
    prev = curr;
  }

  return prev[b.length];
}

/**
 * How much `obfuscated` differs from `original`, as a percentage.
 * 0 = identical, 100 = completely different.
 */
export function obfuscationPercent(
  original: string,
  obfuscated: string,
  { caseSensitive = true }: { caseSensitive?: boolean } = {},
): number {
  const a = caseSensitive ? original : original.toLowerCase();
  const b = caseSensitive ? obfuscated : obfuscated.toLowerCase();

  const aChars = Array.from(a);
  const bChars = Array.from(b);

  const maxLen = Math.max(aChars.length, bChars.length);
  if (maxLen === 0) return 0;

  const distance = levenshtein(aChars, bChars);

  return Math.round((distance / maxLen) * 1000) / 10; // one decimal
}



export function median(numbers: number[]): number {
  if (numbers.length === 0) return NaN;

  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}



export function percent(value: number, total: number, decimals = 1): number {
  if (total === 0) return 0;

  const factor = 10 ** decimals;
  return Math.round((value / total) * 100 * factor) / factor;
}