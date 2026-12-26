/**
 * nameMatcher.js
 *
 * Cross-script Indian name transliteration & phonetic matching.
 * Supports all 9 Indic scripts (Devanagari/Hindi/Marathi/Bhojpuri, Bengali,
 * Gurmukhi/Punjabi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam) plus Latin.
 *
 * Ensures e.g. "रमेश", "Ramesh", "રમેશ", "রমেশ", "ರಮೇಶ", "ரமேஷ்",
 * "రమేష్", "രമേശ്", "ରମେଶ", and "ਰਮੇਸ਼" all resolve to the same customer.
 */

const INDIC_BLOCK_BASES = [
  0x0900, // Devanagari (Hindi, Marathi, Bhojpuri)
  0x0980, // Bengali / Assamese
  0x0a00, // Gurmukhi (Punjabi)
  0x0a80, // Gujarati
  0x0b00, // Odia
  0x0b80, // Tamil
  0x0c00, // Telugu
  0x0c80, // Kannada
  0x0d00, // Malayalam
];

// ISCII-aligned relative offsets shared across Indic Unicode blocks
const INDEP_VOWELS = {
  0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "ee", 0x09: "u", 0x0a: "oo",
  0x0b: "ri", 0x0c: "lri", 0x0d: "e", 0x0e: "e", 0x0f: "e", 0x10: "ai",
  0x11: "o", 0x12: "o", 0x13: "o", 0x14: "au",
};

const CONSONANTS = {
  0x15: "k", 0x16: "kh", 0x17: "g", 0x18: "gh", 0x19: "n",
  0x1a: "ch", 0x1b: "chh", 0x1c: "j", 0x1d: "jh", 0x1e: "n",
  0x1f: "t", 0x20: "th", 0x21: "d", 0x22: "dh", 0x23: "n",
  0x24: "t", 0x25: "th", 0x26: "d", 0x27: "dh", 0x28: "n", 0x29: "n",
  0x2a: "p", 0x2b: "ph", 0x2c: "b", 0x2d: "bh", 0x2e: "m",
  0x2f: "y", 0x30: "r", 0x31: "r", 0x32: "l", 0x33: "l", 0x34: "l",
  0x35: "v", 0x36: "sh", 0x37: "sh", 0x38: "s", 0x39: "h",
  // Precomposed nukta consonants (Devanagari/Bengali/Gurmukhi)
  0x58: "k", 0x59: "kh", 0x5a: "g", 0x5b: "z", 0x5c: "d", 0x5d: "dh", 0x5e: "f", 0x5f: "y",
  0x79: "z",
};

const MATRAS = {
  0x3e: "aa", 0x3f: "i", 0x40: "ee", 0x41: "u", 0x42: "oo",
  0x43: "ri", 0x44: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai",
  0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au",
};

const REGIONAL_ZERO_CODES = [
  0x0966, // Devanagari ०-९
  0x09e6, // Bengali ০-৯
  0x0a66, // Gurmukhi ੦-੯
  0x0ae6, // Gujarati ૦-૯
  0x0b66, // Odia ୦-୯
  0x0be6, // Tamil ௦-௯
  0x0c66, // Telugu ౦-౯
  0x0ce6, // Kannada ೦-೯
  0x0d66, // Malayalam ൦-൯
];

const HONORIFICS = new Set([
  "ji", "jee", "bhai", "bhaai", "bhaiya", "bhaiyaa", "dada", "didi", "bhabhi",
  "sir", "madam", "mam", "mr", "mrs", "ms", "shri", "sri", "smt", "dr",
  "seth", "uncle", "aunty", "auntie", "kaka", "chacha", "mama", "ben", "babu",
  "garu", "anna", "akka", "cheta", "chechi", "avargal", "sahab", "sahib", "saab",
]);

// Case/postposition suffixes that occasionally stick to names in voice transcripts
const STRIP_TRAILING_TOKENS = new Set([
  "ne", "ko", "ka", "ki", "ke", "se", "me", "mein", "par", "pe", "la", "ne", "kadun",
  "cha", "chi", "che", "chiya", "ni", "nu", "no", "na", "er", "ke", "te",
]);

export function normalizeRegionalDigits(input = "") {
  const s = String(input ?? "");
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    let mapped = null;
    for (const zero of REGIONAL_ZERO_CODES) {
      if (code >= zero && code <= zero + 9) {
        mapped = String(code - zero);
        break;
      }
    }
    out += mapped !== null ? mapped : s[i];
  }
  return out;
}

function getIndicOffset(code) {
  for (const base of INDIC_BLOCK_BASES) {
    if (code >= base && code <= base + 0x7f) {
      return { base, offset: code - base };
    }
  }
  return null;
}

export function transliterateToLatin(input = "") {
  const str = normalizeRegionalDigits(String(input ?? "").normalize("NFC"));
  if (!str) return "";

  let out = "";
  let i = 0;
  while (i < str.length) {
    const code = str.charCodeAt(i);
    const info = getIndicOffset(code);

    if (!info) {
      out += str[i];
      i += 1;
      continue;
    }

    const { offset } = info;

    // Virama / halant, nukta, ZWJ/ZWNJ
    if (offset === 0x4d || offset === 0x3c) {
      i += 1;
      continue;
    }

    // Anusvara / Chandrabindu
    if (offset === 0x01 || offset === 0x02) {
      out += "n";
      i += 1;
      continue;
    }

    // Visarga
    if (offset === 0x03) {
      out += "h";
      i += 1;
      continue;
    }

    // Gurmukhi tippi / addak
    if (info.base === 0x0a00 && offset === 0x70) {
      out += "n";
      i += 1;
      continue;
    }
    if (info.base === 0x0a00 && offset === 0x71) {
      i += 1;
      continue;
    }

    // Independent vowels
    if (INDEP_VOWELS[offset]) {
      out += INDEP_VOWELS[offset];
      i += 1;
      continue;
    }

    // Matras (if stray)
    if (MATRAS[offset]) {
      out += MATRAS[offset];
      i += 1;
      continue;
    }

    // Consonants (check optional nukta, then optional matra/virama)
    if (CONSONANTS[offset]) {
      let cons = CONSONANTS[offset];
      let j = i + 1;

      // Optional nukta
      const nextNukta = j < str.length ? getIndicOffset(str.charCodeAt(j)) : null;
      if (nextNukta && nextNukta.offset === 0x3c) {
        if (cons === "ph") cons = "f";
        else if (cons === "j") cons = "z";
        else if (cons === "k") cons = "k";
        j += 1;
      }

      const nextInfo = j < str.length ? getIndicOffset(str.charCodeAt(j)) : null;
      if (nextInfo && nextInfo.offset === 0x4d) {
        // Virama suppresses inherent vowel
        out += cons;
        i = j + 1;
        // Skip optional ZWJ/ZWNJ
        if (i < str.length && (str.charCodeAt(i) === 0x200c || str.charCodeAt(i) === 0x200d)) {
          i += 1;
        }
      } else if (nextInfo && MATRAS[nextInfo.offset]) {
        out += cons + MATRAS[nextInfo.offset];
        i = j + 1;
      } else {
        // Word-final consonant drops inherent schwa in modern Indian names (रमेश -> ramesh)
        const atWordEnd = !nextInfo || /[\s.,;:!?'"()\-\/]/.test(str[j] || " ");
        out += atWordEnd ? cons : cons + "a";
        i = j;
      }
      continue;
    }

    // Skip danda / formatting chars
    if (offset === 0x64 || offset === 0x65) {
      out += " ";
      i += 1;
      continue;
    }

    i += 1;
  }

  return out;
}

export function phoneticNormalizeToken(token = "") {
  let t = transliterateToLatin(token)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (!t) return "";

  t = t
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/sh/g, "s")
    .replace(/chh/g, "ch")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/ai/g, "e")
    .replace(/au/g, "o")
    .replace(/([a-z])\1+/g, "$1")
    // Normalize common ending schwa variation (Ramesha / Ramesh, Suresha / Suresh)
    .replace(/([bcdfghjklmnpqrstvwxyz])a$/g, "$1");

  return t;
}

export function extractNameTokens(name = "") {
  const latin = transliterateToLatin(name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim();
  if (!latin) return [];

  const rawTokens = latin.split(/\s+/).filter(Boolean);
  const filtered = rawTokens.filter((tok, idx) => {
    const norm = phoneticNormalizeToken(tok);
    if (!norm) return false;
    if (HONORIFICS.has(tok) || HONORIFICS.has(norm)) return false;
    if (idx === rawTokens.length - 1 && rawTokens.length > 1 && STRIP_TRAILING_TOKENS.has(tok)) {
      return false;
    }
    return true;
  });

  const base = filtered.length > 0 ? filtered : rawTokens;
  return base.map(phoneticNormalizeToken).filter(Boolean);
}

export function normalizeCustomerKey(name = "") {
  return extractNameTokens(name).join(" ");
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function namesMatch(nameA = "", nameB = "") {
  const rawA = String(nameA || "").trim().toLowerCase();
  const rawB = String(nameB || "").trim().toLowerCase();
  if (!rawA || !rawB) return false;
  if (rawA === rawB) return true;

  const keyA = normalizeCustomerKey(nameA);
  const keyB = normalizeCustomerKey(nameB);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;

  // Compact match ignores spacing (e.g. "Ram Lal" vs "Ramlal")
  const compactA = keyA.replace(/\s+/g, "");
  const compactB = keyB.replace(/\s+/g, "");
  if (compactA.length >= 4 && compactA === compactB) return true;

  // Small phonetic/typo tolerance (e.g. "Ramesh" vs "Ramsh", "Suresh" vs "Sures", "Prakash" vs "Parkash")
  if (compactA.length >= 5 && compactB.length >= 5 && compactA[0] === compactB[0]) {
    if (levenshtein(compactA, compactB) <= 1) return true;
  }

  return false;
}

export function matchesSearchQuery(customerName = "", query = "", phone = "") {
  const q = String(query || "").trim();
  if (!q) return true;
  const lowerName = String(customerName || "").toLowerCase();
  const lowerQ = q.toLowerCase();
  if (lowerName.includes(lowerQ)) return true;
  if (phone && String(phone).includes(normalizeRegionalDigits(q))) return true;

  const keyName = normalizeCustomerKey(customerName);
  const keyQ = normalizeCustomerKey(q);
  if (!keyQ) return false;
  return keyName.includes(keyQ) || keyName.replace(/\s+/g, "").includes(keyQ.replace(/\s+/g, ""));
}

export function findMatchingCustomer(customers = [], targetName = "") {
  if (!targetName || !Array.isArray(customers) || customers.length === 0) return null;
  const cleanTarget = String(targetName).trim();
  if (!cleanTarget) return null;

  // 1. Exact case-insensitive match
  const exact = customers.find(
    (c) => c && c.isActive !== false && String(c.name || "").trim().toLowerCase() === cleanTarget.toLowerCase()
  );
  if (exact) return exact;

  // 2. Exact canonical cross-script key match
  const targetKey = normalizeCustomerKey(cleanTarget);
  if (!targetKey) return null;
  const phoneticMatches = customers.filter(
    (c) => c && c.isActive !== false && normalizeCustomerKey(c.name || "") === targetKey
  );
  if (phoneticMatches.length === 1) return phoneticMatches[0];
  if (phoneticMatches.length > 1) {
    // Prefer the customer with highest pending balance or existing entries/activity
    return [...phoneticMatches].sort(
      (a, b) => Number(b.totalOwed || 0) - Number(a.totalOwed || 0)
    )[0];
  }

  // 3. Fuzzy phonetic match (Levenshtein <= 1 on compact key)
  const fuzzy = customers.find((c) => c && c.isActive !== false && namesMatch(c.name, cleanTarget));
  return fuzzy || null;
}

export function findCustomerInText(customers = [], text = "") {
  if (!text || !Array.isArray(customers) || customers.length === 0) return null;
  const qTokens = extractNameTokens(text);
  if (qTokens.length === 0) return null;
  const qTokenSet = new Set(qTokens);

  let best = null;
  let bestScore = 0;

  for (const item of customers) {
    if (!item || item.isActive === false) continue;
    const cTokens = extractNameTokens(item.name || "");
    if (cTokens.length === 0) continue;

    // Exact full token sequence match scores highest
    const exactAll = cTokens.every((tok) => qTokenSet.has(tok));
    if (exactAll) {
      const score = 100 + cTokens.length * 10;
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
      continue;
    }

    // First-name cross-script match (only if >= 3 chars to avoid accidental hits)
    const first = cTokens[0];
    if (first.length >= 3) {
      if (qTokenSet.has(first)) {
        const score = 50 + first.length;
        if (score > bestScore) {
          best = item;
          bestScore = score;
        }
      } else if (first.length >= 5) {
        const nearHit = qTokens.some(
          (qt) => qt.length >= 5 && qt[0] === first[0] && levenshtein(qt, first) <= 1
        );
        if (nearHit && 40 > bestScore) {
          best = item;
          bestScore = 40;
        }
      }
    }
  }

  return best;
}

export function findDuplicateCustomerPairs(customers = []) {
  const active = (customers || []).filter((c) => c && c.isActive !== false && c.name);
  const groups = new Map();

  for (const c of active) {
    const key = normalizeCustomerKey(c.name);
    if (!key || key.length < 3) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }

  const pairs = [];
  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    // Choose the account with the higher balance/activity as primary target
    const sorted = [...list].sort(
      (a, b) =>
        Number(b.totalOwed ?? b.pending ?? 0) - Number(a.totalOwed ?? a.pending ?? 0) ||
        String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
    );
    const primary = sorted[0];
    for (let i = 1; i < sorted.length; i += 1) {
      pairs.push({
        key,
        primary,
        duplicate: sorted[i],
      });
    }
  }

  return pairs;
}
