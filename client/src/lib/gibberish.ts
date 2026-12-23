// Is this reminder keyboard mash / a pocket-dial? ("jkfdsjkl", "asdfasdf", "hhhhhhh", "???")
// Only judges Latin-letter text: other scripts (Arabic, Hindi, Japanese, …) are never flagged.
// Kept loose on purpose: short-hand like "tmrw", "brb", "lol", names and brands pass.
const KEYBOARD_RUNS = ["qwer", "wert", "erty", "rtyu", "tyui", "yuio", "uiop", "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl", "zxcv", "xcvb", "cvbn", "vbnm", "jkl;", "poiu", "lkjh", "mnbv", "fdsa", "rewq"];

function badWord(w: string): boolean {
  if (/(.)\1{3,}/.test(w)) return true;                          // hhhh, aaaaa
  if (w.length >= 5 && !/[aeiouy]/.test(w)) return true;         // jkfdsk
  if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(w)) return true;         // 5 consonants in a row
  if (w.length >= 4 && KEYBOARD_RUNS.some((k) => w.includes(k))) return true;
  if (w.length >= 6) {
    const half = w.length / 2;
    if (Number.isInteger(half) && w.slice(0, half) === w.slice(half)) return true; // asdasd
  }
  return false;
}

export function looksLikeGibberish(text: string): boolean {
  const t = (text || "").trim();
  if (!t) return false;
  // other writing systems: leave them alone
  if (/[^\u0000-\u024F\u1E00-\u1EFF\s\d\p{P}\p{S}]/u.test(t)) return false;
  const words = t.toLowerCase().match(/[a-zà-ÿ]+/g) ?? [];
  if (!words.length) return true;                                 // only symbols / numbers: "???", "....", "123"
  const counted = words.filter((w) => w.length >= 3);
  if (!counted.length) return t.replace(/\s/g, "").length <= 1;   // a single letter → pocket tap
  const bad = counted.filter(badWord).length;
  return bad / counted.length > 0.5;
}
