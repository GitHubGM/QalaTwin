import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries, formatSchoolBalance, getDictionary, languages, numberFormatter, resolveLanguage } from "../src/i18n/index.ts";

function collectKeys(value: unknown, path = ""): string[] {
  if (typeof value === "string") {
    assert.ok(value.trim(), `Missing translation for ${path}`);
    return [path];
  }
  assert.ok(value && typeof value === "object" && !Array.isArray(value), `Invalid translation at ${path}`);
  const items = Object.entries(value);
  assert.ok(items.length > 0, `Empty translation group at ${path}`);
  return items.flatMap(([key, entry]) => collectKeys(entry, path ? `${path}.${key}` : key)).sort();
}

test("all three languages have identical keys and nonempty translations", () => {
  const expected = collectKeys(dictionaries.kk);
  for (const lang of languages) {
    assert.deepEqual(collectKeys(getDictionary(lang)), expected, lang);
  }
});

test("a supported URL language overrides storage and the default is Kazakh", () => {
  assert.equal(resolveLanguage("?lang=kk", "ru"), "kk");
  assert.equal(resolveLanguage("?other=1&lang=en", null), "en");
  assert.equal(resolveLanguage("?lang=xx", "ru"), "ru");
  assert.equal(resolveLanguage("", "xx"), "kk");
  assert.equal(resolveLanguage(""), "kk");
});

test("display formats one decimal in the selected language", () => {
  assert.equal(numberFormatter("en").format(86), "86.0");
  assert.equal(numberFormatter("ru").format(86), "86,0");
  assert.equal(numberFormatter("kk").format(86), "86,0");
});

test("school balance shows an unsigned shortfall, a signed surplus, and a standalone balanced label", () => {
  for (const lang of languages) {
    const labels = getDictionary(lang).results;
    assert.equal(formatSchoolBalance(lang, -216), labels.socialDeficit + ": 216");
    assert.equal(formatSchoolBalance(lang, 84), labels.socialSurplus + ": +84");
    assert.equal(formatSchoolBalance(lang, 0), labels.socialBalanced);
  }
});
