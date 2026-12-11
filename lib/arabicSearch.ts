const TASHKEEL = /[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭ]/gu;
const TATWEEL = /ـ/gu;
const ALEF = /[آأإٱ]/gu;
const ARABIC_DIGITS = /[٠-٩۰-۹]/gu;

function westernDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
}

export function normalizeArabicSearch(text: string): string {
  return text
    .normalize("NFKC")
    .replace(TASHKEEL, "")
    .replace(TATWEEL, "")
    .replace(ALEF, "ا")
    .replace(/ى/gu, "ي")
    .replace(/ة/gu, "ه")
    .replace(ARABIC_DIGITS, westernDigit)
    .toLocaleLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

export function matchesSearch(fields: readonly (string | null | undefined)[], query: string): boolean {
  const clean = normalizeArabicSearch(query);
  if (!clean) return true;
  const haystack = normalizeArabicSearch(fields.filter(Boolean).join(" "));
  return clean.split(" ").every(term => haystack.includes(term));
}
