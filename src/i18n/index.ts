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

export function formatNumber(lang: Lang, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locales[lang], options);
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
