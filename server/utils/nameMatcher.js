"use strict";

/**
 * nameMatcher.js (CommonJS server mirror)
 *
 * Cross-script Indian name transliteration & phonetic matching across all 9 Indic scripts
 * (Devanagari/Hindi/Marathi/Bhojpuri, Bengali, Gurmukhi/Punjabi, Gujarati, Odia, Tamil,
 * Telugu, Kannada, Malayalam) plus Latin.
 */

const INDIC_BLOCK_BASES = [
  0x0900, 0x0980, 0x0a00, 0x0a80, 0x0b00, 0x0b80, 0x0c00, 0x0c80, 0x0d00,
];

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
  0x58: "k", 0x59: "kh", 0x5a: "g", 0x5b: "z", 0x5c: "d", 0x5d: "dh", 0x5e: "f", 0x5f: "y",
  0x79: "z",
};

const MATRAS = {
  0x3e: "aa", 0x3f: "i", 0x40: "ee", 0x41: "u", 0x42: "oo",
  0x43: "ri", 0x44: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai",
  0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au",
};

const REGIONAL_ZERO_CODES = [
  0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66,
];

const HONORIFICS = new Set([
  "ji", "jee", "bhai", "bhaai", "bhaiya", "bhaiyaa", "dada", "didi", "bhabhi",
  "sir", "madam", "mam", "mr", "mrs", "ms", "shri", "sri", "smt", "dr",
  "seth", "uncle", "aunty", "auntie", "kaka", "chacha", "mama", "ben", "babu",
  "garu", "anna", "akka", "cheta", "chechi", "avargal", "sahab", "sahib", "saab",
]);

const STRIP_TRAILING_TOKENS = new Set([
  "ne", "ko", "ka", "ki", "ke", "se", "me", "mein", "par", "pe", "la", "kadun",
  "cha", "chi", "che", "chiya", "ni", "nu", "no", "na", "er", "te",
]);

function normalizeRegionalDigits(input = "") {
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

function transliterateToLatin(input = "") {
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
    if (offset === 0x4d || offset === 0x3c) {
      i += 1;
      continue;
    }
    if (offset === 0x01 || offset === 0x02) {
      out += "n";
      i += 1;
      continue;
    }
    if (offset === 0x03) {
      out += "h";
      i += 1;
      continue;
    }
    if (info.base === 0x0a00 && offset === 0x70) {
      out += "n";
      i += 1;
      continue;
    }
    if (info.base === 0x0a00 && offset === 0x71) {
      i += 1;
      continue;
    }
    if (INDEP_VOWELS[offset]) {
      out += INDEP_VOWELS[offset];
      i += 1;
      continue;
    }
    if (MATRAS[offset]) {
      out += MATRAS[offset];
      i += 1;
      continue;
    }
    if (CONSONANTS[offset]) {
      let cons = CONSONANTS[offset];
      let j = i + 1;

      const nextNukta = j < str.length ? getIndicOffset(str.charCodeAt(j)) : null;
      if (nextNukta && nextNukta.offset === 0x3c) {
        if (cons === "ph") cons = "f";
        else if (cons === "j") cons = "z";
        j += 1;
      }

      const nextInfo = j < str.length ? getIndicOffset(str.charCodeAt(j)) : null;
      if (nextInfo && nextInfo.offset === 0x4d) {
        out += cons;
        i = j + 1;
        if (i < str.length && (str.charCodeAt(i) === 0x200c || str.charCodeAt(i) === 0x200d)) {
          i += 1;
        }
      } else if (nextInfo && MATRAS[nextInfo.offset]) {
        out += cons + MATRAS[nextInfo.offset];
        i = j + 1;
      } else {
        const atWordEnd = !nextInfo || /[\s.,;:!?'"()\-\/]/.test(str[j] || " ");
        out += atWordEnd ? cons : cons + "a";
        i = j;
      }
      continue;
    }
    if (offset === 0x64 || offset === 0x65) {
      out += " ";
      i += 1;
      continue;
    }
    i += 1;
  }

  return out;
}

function phoneticNormalizeToken(token = "") {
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
    .replace(/([bcdfghjklmnpqrstvwxyz])a$/g, "$1");

  return t;
}

function extractNameTokens(name = "") {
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

function normalizeCustomerKey(name = "") {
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

function namesMatch(nameA = "", nameB = "") {
  const rawA = String(nameA || "").trim().toLowerCase();
  const rawB = String(nameB || "").trim().toLowerCase();
  if (!rawA || !rawB) return false;
  if (rawA === rawB) return true;

  const keyA = normalizeCustomerKey(nameA);
  const keyB = normalizeCustomerKey(nameB);
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;

  const compactA = keyA.replace(/\s+/g, "");
  const compactB = keyB.replace(/\s+/g, "");
  if (compactA.length >= 4 && compactA === compactB) return true;

  if (compactA.length >= 5 && compactB.length >= 5 && compactA[0] === compactB[0]) {
    if (levenshtein(compactA, compactB) <= 1) return true;
  }
  return false;
}

function findMatchingCustomer(customers = [], targetName = "") {
  if (!targetName || !Array.isArray(customers) || customers.length === 0) return null;
  const cleanTarget = String(targetName).trim();
  if (!cleanTarget) return null;

  const exact = customers.find(
    (c) => c && c.isActive !== false && String(c.name || "").trim().toLowerCase() === cleanTarget.toLowerCase()
  );
  if (exact) return exact;

  const targetKey = normalizeCustomerKey(cleanTarget);
  if (!targetKey) return null;
  const phoneticMatches = customers.filter(
    (c) => c && c.isActive !== false && normalizeCustomerKey(c.name || "") === targetKey
  );
  if (phoneticMatches.length === 1) return phoneticMatches[0];
  if (phoneticMatches.length > 1) {
    return [...phoneticMatches].sort(
      (a, b) => Number(b.totalOwed || 0) - Number(a.totalOwed || 0)
    )[0];
  }

  return customers.find((c) => c && c.isActive !== false && namesMatch(c.name, cleanTarget)) || null;
}

function findCustomerInText(customers = [], text = "") {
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

    if (cTokens.every((tok) => qTokenSet.has(tok))) {
      const score = 100 + cTokens.length * 10;
      if (score > bestScore) {
        best = item;
        bestScore = score;
      }
      continue;
    }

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

module.exports = {
  normalizeRegionalDigits,
  transliterateToLatin,
  phoneticNormalizeToken,
  extractNameTokens,
  normalizeCustomerKey,
  namesMatch,
  findMatchingCustomer,
  findCustomerInText,
};
