/**
 * Numéros et prénoms écrits dans un message : « 22 123 456 », « +216 22123456 », « 0033 6 12 34 56 78 »,
 * chiffres arabes « ٢٢١٢٣٤٥٦ »… Tunisie et étranger.
 */

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
const toAsciiDigits = (text: string) => text.replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) & 0xf) % 10));

/**
 * Numéro saisi → format international (+21622123456). 8 chiffres = numéro tunisien. Un numéro local étranger
 * (06…, 9 ou 10 chiffres commençant par 0) est gardé tel quel. null si ce n'est pas un numéro.
 */
export function normalizePhone(raw: string): string | null {
  const text = toAsciiDigits(raw).trim();
  const plus = text.startsWith("+");
  let digits = text.replace(/\D/g, "");
  if (plus) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.length === 11 && digits.startsWith("216")) return `+${digits}`;
  if (digits.length === 8 && /^[2-9]/.test(digits)) return `+216${digits}`;
  if ((digits.length === 9 || digits.length === 10) && digits.startsWith("0")) return digits;
  return null;
}

/** Premier numéro de téléphone du texte, normalisé ; null s'il n'y en a pas. */
export function extractPhone(text: string): string | null {
  const candidates = toAsciiDigits(text).match(/(?:\+|00)?\d[\d\s.\-()/]{6,20}\d/g) ?? [];
  for (const candidate of candidates) {
    const phone = normalizePhone(candidate);
    if (phone) return phone;
  }
  return null;
}

const NAME_INTRO = /(?:je m['’]appelle|moi c['’]est|mon nom (?:est|c['’]est)|my name is|esmi|ismi|asmi|اسمي|إسمي)\s*:?\s*([\p{L}'’ -]{2,40})/iu;
/** Mots qui accompagnent souvent un numéro : jamais pris pour un nom. */
const NOT_A_NAME = new Set([
  "numero", "numéro", "num", "tel", "tél", "telephone", "téléphone", "voici", "voila", "voilà", "mon", "ma", "c'est", "cest", "merci",
  "ok", "oui", "non", "hedha", "hetha", "houni", "raqmi", "ra9mi", "noumrou", "number", "phone", "my", "is", "here", "call", "me",
  "رقمي", "هذا", "الرقم", "نمرتي", "شكرا", "appelez", "moi", "svp", "stp", "bonjour", "salut", "aslema", "slm", "le", "et",
]);

const tidy = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => (/^\p{Ll}/u.test(w) ? w[0].toLocaleUpperCase("fr") + w.slice(1) : w))
    .join(" ");

/**
 * Nom donné par le contact : « je m'appelle Sami Ben Ali », « esmi Sami », ou un message qui ne contient
 * que le nom et le numéro (« Sami Ben Ali 22 123 456 »). Chaîne vide sinon.
 */
export function extractName(text: string): string {
  const intro = text.match(NAME_INTRO);
  if (intro) {
    const name = intro[1].split(/[,.;!?\n]| et | w /)[0];
    if (name.trim().length >= 2) return tidy(name);
  }
  const rest = toAsciiDigits(text)
    .replace(/(?:\+|00)?\d[\d\s.\-()/]{6,20}\d/g, " ")
    .replace(/[,.;:!?()\n]/g, " ")
    .trim();
  const words = rest.split(/\s+/).filter(Boolean);
  if (words.length >= 1 && words.length <= 3 && words.every((w) => /^[\p{L}'’-]{2,}$/u.test(w) && !NOT_A_NAME.has(w.toLowerCase()))) return tidy(rest);
  return "";
}

/** Langue d'un message, pour répondre dans la même : arabe (lettres arabes), anglais, sinon français. */
export function guessLanguage(text: string): "fr" | "en" | "ar" {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/\b(hello|hi|hey|price|how much|please|thanks|thank you|information|interested|course|training)\b/i.test(text) && !/\b(bonjour|salut|merci|prix|svp|formation)\b/i.test(text)) return "en";
  return "fr";
}
