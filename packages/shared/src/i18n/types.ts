import type { en } from './locales/en.js';

export type I18nKey = keyof typeof en;
export type I18nDictionary = Record<I18nKey, string>;
