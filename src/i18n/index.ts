import en from "./en.json" with { type: "json" };
import kk from "./kk.json" with { type: "json" };
import ru from "./ru.json" with { type: "json" };

export const languages = ["kk", "ru", "en"] as const;
export type Lang = (typeof languages)[number];
export type Dictionary = typeof kk;
export const languageKey = "qalatwin.lang";

export const dictionaries = { kk, ru, en } satisfies Record<Lang, Dictionary>;

export function isLanguage(value: unknown): value is Lang {
  return value === "kk" || value === "ru" || value === "en";
}

export function resolveLanguage(search: string | URLSearchParams, storageLang?: string | null): Lang {
  const override = new URLSearchParams(search).get("lang");
  if (isLanguage(override)) return override;
  return isLanguage(storageLang) ? storageLang : "kk";
}

export function getDictionary(lang: Lang): Dictionary {
  return dictionaries[lang];
}

const locales = { kk: "kk-KZ", ru: "ru-KZ", en: "en-GB" } satisfies Record<Lang, string>;

/** Every number, date and plural rule in the UI uses the same regional locale. */
export function localeFor(lang: Lang) {
  return locales[lang];
}

// Kazakh numbers use a non-breaking space for thousands and a comma for decimals (2 100,5; 3%).
// Some Chromium builds accept kk-KZ but format it with English separators, which also broke
// hydration because the server formats correctly. So Kazakh numbers are formatted the same way
// everywhere: with en-US rules and the separators swapped.
type NumberFormatter = { format: (value: number) => string };
function kazakhFormat(options?: Intl.NumberFormatOptions): NumberFormatter {
  const base = new Intl.NumberFormat("en-US", options);
  return { format: value => base.format(value).replace(/[,.]/g, char => char === "," ? "\u00a0" : ",") };
}

export function formatNumber(lang: Lang, options?: Intl.NumberFormatOptions): NumberFormatter {
  return lang === "kk" ? kazakhFormat(options) : new Intl.NumberFormat(locales[lang], options);
}

const kazakhMonths = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const pad2 = (value: number) => String(value).padStart(2, "0");

/** Dates in the same way on the server and in every browser; Kazakh is formatted by hand for the reason above. */
export function formatDate(lang: Lang, date: Date, style: "long" | "dateTime") {
  if (lang === "kk") {
    const day = style === "long"
      ? `${date.getFullYear()} ж. ${date.getDate()} ${kazakhMonths[date.getMonth()]}`
      : `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}`;
    return style === "long" ? day : `${day}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }
  return new Intl.DateTimeFormat(locales[lang], style === "long" ? { dateStyle: "long" } : { dateStyle: "short", timeStyle: "short" }).format(date);
}

export function numberFormatter(lang: Lang, digits = 1) {
  return formatNumber(lang, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatSchoolBalance(lang: Lang, balance: number): string {
  const labels = getDictionary(lang).results;
  if (balance === 0) return labels.socialBalanced;
  const magnitude = numberFormatter(lang, 0).format(Math.abs(balance));
  return labels.socialBalanceValue
    .replace("{label}", balance < 0 ? labels.socialDeficit : labels.socialSurplus)
    .replace("{value}", balance < 0 ? magnitude : "+" + magnitude);
}
