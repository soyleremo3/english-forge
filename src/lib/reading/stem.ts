// Basit İngilizce kök bulma (SPEC 8.1: kelime kapsaması ve sözlük). Saf; sözlük ya da kütüphane kullanmaz.
// Tam bir lemmatizer değildir: bir kelime için olası kök biçimlerini sırayla üretir (önce kelimenin kendisi),
// eşleştirme bu adaylardan bilinen ilkini kullanır. Böylece "running" → run, "cities" → city, "went" → go.

/** Sık düzensiz biçimler → kök. */
const IRREGULAR: Readonly<Record<string, string>> = {
  am: "be", is: "be", are: "be", was: "be", were: "be", been: "be", being: "be",
  has: "have", had: "have", having: "have",
  does: "do", did: "do", done: "do",
  went: "go", gone: "go", goes: "go",
  said: "say", says: "say", made: "make", took: "take", taken: "take", came: "come", saw: "see", seen: "see",
  knew: "know", known: "know", got: "get", gotten: "get", gave: "give", given: "give", found: "find",
  thought: "think", told: "tell", became: "become", left: "leave", felt: "feel", brought: "bring",
  began: "begin", begun: "begin", kept: "keep", held: "hold", wrote: "write", written: "write",
  stood: "stand", heard: "hear", meant: "mean", met: "meet", ran: "run", paid: "pay", sat: "sit",
  spoke: "speak", spoken: "speak", led: "lead", grew: "grow", grown: "grow", lost: "lose", fell: "fall",
  fallen: "fall", sent: "send", built: "build", understood: "understand", drew: "draw", drawn: "draw",
  broke: "break", broken: "break", spent: "spend", rose: "rise", risen: "rise", drove: "drive",
  driven: "drive", bought: "buy", wore: "wear", worn: "wear", chose: "choose", chosen: "choose",
  sought: "seek", threw: "throw", thrown: "throw", caught: "catch", ate: "eat", eaten: "eat",
  fought: "fight", flew: "fly", flown: "fly", forgot: "forget", forgotten: "forget", hid: "hide",
  hidden: "hide", rode: "ride", ridden: "ride", rang: "ring", sang: "sing", sung: "sing", slept: "sleep",
  stole: "steal", stolen: "steal", swam: "swim", taught: "teach", woke: "wake", woken: "wake", won: "win",
  shook: "shake", shaken: "shake", struck: "strike", hung: "hang", fed: "feed", fled: "flee", bent: "bend",
  lit: "light", laid: "lay", lay: "lie", lain: "lie", dug: "dig", bit: "bite", bitten: "bite",
  blew: "blow", blown: "blow", froze: "freeze", frozen: "freeze", tore: "tear", torn: "tear",
  sold: "sell", shot: "shoot", spun: "spin", stuck: "stick", swore: "swear",
  sworn: "swear", swept: "sweep", wept: "weep", wound: "wind", dealt: "deal", dreamt: "dream",
  learnt: "learn", burnt: "burn", spelt: "spell", leapt: "leap", knelt: "kneel", crept: "creep",
  children: "child", men: "man", women: "woman", people: "person", feet: "foot", teeth: "tooth",
  mice: "mouse", geese: "goose", wives: "wife", lives: "life", knives: "knife", leaves: "leaf",
  wolves: "wolf", halves: "half", selves: "self", themselves: "themselves",
  better: "good", best: "good", worse: "bad", worst: "bad", further: "far", farther: "far",
  furthest: "far", farthest: "far", less: "little", least: "little", more: "many", most: "many",
};

/** Kısaltmalar: "don't" → do, "won't" → will, "I'll" → i, "John's" → john. */
const CONTRACTIONS: Readonly<Record<string, string>> = {
  "won't": "will",
  "can't": "can",
  "shan't": "shall",
  "ain't": "be",
};

const VOWELS = new Set(["a", "e", "i", "o", "u"]);

function isDoubleConsonant(w: string): boolean {
  const a = w.at(-1);
  const b = w.at(-2);
  return a !== undefined && a === b && !VOWELS.has(a) && !["l", "s", "z"].includes(a);
}

/** Kesme işaretlerini düzleştirir, küçük harfe çevirir, kısaltma eklerini atar. */
export function normalizeWord(raw: string): string {
  const w = raw.toLowerCase().replace(/[‘’ʼ]/g, "'").replace(/^'+|'+$/g, "");
  if (CONTRACTIONS[w]) return CONTRACTIONS[w];
  return w.replace(/n't$/, "").replace(/'(s|ll|re|ve|d|m)$/, "");
}

/**
 * Olası kök biçimleri, en olasıdan başlayarak (ilk öğe her zaman kelimenin kendisi).
 * Örn. "running" → ["running", "run", "runn", "runne"], "cities" → ["cities", "city", "citie", "citi"].
 */
export function stemCandidates(raw: string): string[] {
  const w = normalizeWord(raw);
  const out: string[] = [w];
  const add = (x: string) => {
    if (x.length >= 2 && !out.includes(x)) out.push(x);
  };
  if (IRREGULAR[w]) add(IRREGULAR[w]);
  if (w.length <= 3) return out;

  if (w.endsWith("ies")) add(`${w.slice(0, -3)}y`);
  if (w.endsWith("ied")) add(`${w.slice(0, -3)}y`);
  if (w.endsWith("ier")) add(`${w.slice(0, -3)}y`);
  if (w.endsWith("iest")) add(`${w.slice(0, -4)}y`);
  if (w.endsWith("ily") && w.length > 5) add(`${w.slice(0, -3)}y`);

  if (w.endsWith("ing") && w.length > 4) {
    const base = w.slice(0, -3);
    if (isDoubleConsonant(base)) add(base.slice(0, -1));
    add(base);
    add(`${base}e`);
  }
  if (w.endsWith("ed") && w.length > 3) {
    const base = w.slice(0, -2);
    if (isDoubleConsonant(base)) add(base.slice(0, -1));
    add(base);
    add(w.slice(0, -1)); // liked → like
  }
  if (w.endsWith("est") && w.length > 5) {
    const base = w.slice(0, -3);
    if (isDoubleConsonant(base)) add(base.slice(0, -1));
    add(base);
    add(`${base}e`);
  }
  if (w.endsWith("er") && w.length > 4) {
    const base = w.slice(0, -2);
    if (isDoubleConsonant(base)) add(base.slice(0, -1));
    add(base);
    add(`${base}e`);
  }
  if (w.endsWith("ly") && w.length > 4) add(w.slice(0, -2));
  if (w.endsWith("es") && /(?:ss|sh|ch|x|z|o)es$/.test(w)) add(w.slice(0, -2));
  if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) add(w.slice(0, -1));
  return out;
}

/** Bilinen biçimler kümesinde kelimenin bir kökü var mı? */
export function isKnownWord(raw: string, known: ReadonlySet<string>): boolean {
  return stemCandidates(raw).some((c) => known.has(c));
}

/**
 * Sözlük önbelleği anahtarı için tek bir kök tahmini: düzensiz biçim varsa o, yoksa en olası kural sonucu.
 * Bilinen bir liste verilirse önce ondaki eşleşme seçilir.
 */
export function guessLemma(raw: string, known?: ReadonlySet<string>): string {
  const candidates = stemCandidates(raw);
  if (known) {
    const hit = candidates.find((c) => known.has(c));
    if (hit) return hit;
  }
  const w = candidates[0] ?? "";
  if (IRREGULAR[w]) return IRREGULAR[w];
  return w;
}
