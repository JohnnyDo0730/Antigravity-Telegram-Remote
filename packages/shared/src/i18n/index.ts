import { en } from './locales/en.js';
import { zhCN } from './locales/zh-CN.js';
import { zhTW } from './locales/zh-TW.js';
import type { I18nDictionary, I18nKey } from './types.js';

export type { I18nDictionary, I18nKey };

export interface LocaleMeta {
  readonly code: SupportedLocale;
  readonly nativeName: string;
  readonly englishName: string;
  readonly aliases: readonly string[];
}

export const LOCALE_CATALOG = {
  en,
  'zh-TW': zhTW,
  'zh-CN': zhCN
} as const satisfies Record<string, I18nDictionary>;

export type SupportedLocale = keyof typeof LOCALE_CATALOG;
export type LocaleSetting = 'auto' | SupportedLocale;

export const DEFAULT_LOCALE: SupportedLocale = 'en';

export const SUPPORTED_LOCALES: readonly LocaleMeta[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    aliases: ['en', 'en-us', 'en-gb', 'en-au', 'en-ca']
  },
  {
    code: 'zh-TW',
    nativeName: '繁體中文',
    englishName: 'Traditional Chinese',
    aliases: ['zh-tw', 'zh-hant', 'zh-hk', 'zh-mo', 'zh-cht']
  },
  {
    code: 'zh-CN',
    nativeName: '简体中文',
    englishName: 'Simplified Chinese',
    aliases: ['zh-cn', 'zh-hans', 'zh-sg', 'zh-chs', 'zh']
  }
];

export function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALE_CATALOG, value);
}

export function isLocaleSetting(value: unknown): value is LocaleSetting {
  return value === 'auto' || isSupportedLocale(value);
}

export function normalizeLocaleTag(tag?: string | null): SupportedLocale | undefined {
  if (!tag || typeof tag !== 'string') return undefined;
  const trimmed = tag.trim();
  if (!trimmed) return undefined;
  if (isSupportedLocale(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase().replace(/_/g, '-');
  for (const meta of SUPPORTED_LOCALES) {
    if (meta.code.toLowerCase() === lower || meta.aliases.includes(lower)) {
      return meta.code;
    }
  }
  // Prefix match (e.g. "zh-tw-..." -> "zh-TW", "zh-hans-..." -> "zh-CN", "en-..." -> "en")
  // Check longer aliases first so "zh-tw-..." does not match generic "zh"
  const sortedPrefixes = SUPPORTED_LOCALES.flatMap((meta) =>
    meta.aliases.map((alias) => ({ code: meta.code, alias }))
  ).sort((a, b) => b.alias.length - a.alias.length);
  for (const entry of sortedPrefixes) {
    if (lower.startsWith(`${entry.alias}-`)) {
      return entry.code;
    }
  }
  if (lower.startsWith('zh-hant')) return 'zh-TW';
  if (lower.startsWith('zh-hans') || lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('en')) return 'en';
  return undefined;
}

export function resolveLocale(setting?: string | null, ideLanguage?: string | null): SupportedLocale {
  if (setting && setting !== 'auto') {
    const explicit = normalizeLocaleTag(setting);
    if (explicit) return explicit;
  }
  const fromIde = normalizeLocaleTag(ideLanguage);
  if (fromIde) return fromIde;
  return DEFAULT_LOCALE;
}

export function getLocaleMeta(locale: SupportedLocale): LocaleMeta {
  return SUPPORTED_LOCALES.find((m) => m.code === locale) ?? SUPPORTED_LOCALES[0];
}

export function formatLocaleSettingLabel(setting: LocaleSetting, effective: SupportedLocale): string {
  if (setting === 'auto') {
    const meta = getLocaleMeta(effective);
    return `${t(effective, 'locale.auto')} · ${meta.nativeName}`;
  }
  return getLocaleMeta(setting).nativeName;
}

export function t(
  locale: SupportedLocale,
  key: I18nKey,
  params?: Record<string, string | number | undefined | null>
): string {
  const dict = LOCALE_CATALOG[locale] ?? LOCALE_CATALOG[DEFAULT_LOCALE];
  const template = dict[key] ?? LOCALE_CATALOG[DEFAULT_LOCALE][key] ?? String(key);
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    const val = params[name];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function createTranslator(getLocale: () => SupportedLocale) {
  return (key: I18nKey, params?: Record<string, string | number | undefined | null>): string =>
    t(getLocale(), key, params);
}
