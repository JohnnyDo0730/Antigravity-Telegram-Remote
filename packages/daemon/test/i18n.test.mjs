import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LOCALE,
  LOCALE_CATALOG,
  SUPPORTED_LOCALES,
  formatLocaleSettingLabel,
  normalizeLocaleTag,
  resolveLocale,
  t
} from '../../shared/dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, '../../extension');

function extractPlaceholders(template) {
  const matches = template.match(/\{([a-zA-Z0-9_]+)\}/g) || [];
  return Array.from(new Set(matches)).sort();
}

test('resolveLocale and normalizeLocaleTag handle auto, IDE locale tags, and explicit overrides', () => {
  assert.equal(normalizeLocaleTag('zh-tw'), 'zh-TW');
  assert.equal(normalizeLocaleTag('zh_TW'), 'zh-TW');
  assert.equal(normalizeLocaleTag('zh-Hant-TW'), 'zh-TW');
  assert.equal(normalizeLocaleTag('zh-HK'), 'zh-TW');
  assert.equal(normalizeLocaleTag('zh-cn'), 'zh-CN');
  assert.equal(normalizeLocaleTag('zh_CN'), 'zh-CN');
  assert.equal(normalizeLocaleTag('zh-Hans-CN'), 'zh-CN');
  assert.equal(normalizeLocaleTag('zh-SG'), 'zh-CN');
  assert.equal(normalizeLocaleTag('zh'), 'zh-CN');
  assert.equal(normalizeLocaleTag('en-US'), 'en');
  assert.equal(normalizeLocaleTag('en-GB'), 'en');
  assert.equal(normalizeLocaleTag('fr-FR'), undefined);

  assert.equal(resolveLocale('auto', 'zh-tw'), 'zh-TW');
  assert.equal(resolveLocale('auto', 'zh-cn'), 'zh-CN');
  assert.equal(resolveLocale('auto', 'en-US'), 'en');
  assert.equal(resolveLocale('auto', 'de-DE'), DEFAULT_LOCALE);
  assert.equal(resolveLocale('auto', ''), DEFAULT_LOCALE);
  assert.equal(resolveLocale('en', 'zh-tw'), 'en');
  assert.equal(resolveLocale('zh-TW', 'en-US'), 'zh-TW');
  assert.equal(resolveLocale('zh-CN', 'en-US'), 'zh-CN');
});

test('t() interpolates placeholders cleanly and formatLocaleSettingLabel formats auto & explicit settings', () => {
  assert.equal(t('en', 'bot.time.minsAgo', { n: 5 }), '5m ago');
  assert.equal(t('zh-TW', 'bot.time.minsAgo', { n: 5 }), '5分鐘前');
  assert.equal(t('zh-CN', 'bot.time.minsAgo', { n: 5 }), '5分钟前');
  assert.equal(t('en', 'ext.menu.step1SetDesc', { user: '' }), '✅ Configured');
  assert.equal(t('en', 'ext.menu.step1SetDesc', { user: ' (@demo_bot)' }), '✅ Configured (@demo_bot)');
  assert.match(formatLocaleSettingLabel('auto', 'zh-TW'), /繁體中文/);
  assert.match(formatLocaleSettingLabel('auto', 'zh-CN'), /简体中文/);
  assert.equal(formatLocaleSettingLabel('en', 'en'), 'English');
});

test('all registered locales share identical keys and placeholder variables with canonical English dictionary', () => {
  const canonicalKeys = Object.keys(LOCALE_CATALOG.en).sort();
  assert.ok(canonicalKeys.length > 100);

  for (const meta of SUPPORTED_LOCALES) {
    const dict = LOCALE_CATALOG[meta.code];
    assert.ok(dict, `Missing LOCALE_CATALOG entry for ${meta.code}`);
    const keys = Object.keys(dict).sort();
    assert.deepEqual(keys, canonicalKeys, `Key mismatch in locale ${meta.code}`);

    for (const key of canonicalKeys) {
      const value = dict[key];
      assert.equal(typeof value, 'string', `${meta.code}.${key} must be a string`);
      assert.ok(value.length > 0, `${meta.code}.${key} must not be empty`);

      const expectedVars = extractPlaceholders(LOCALE_CATALOG.en[key]);
      const actualVars = extractPlaceholders(value);
      assert.deepEqual(actualVars, expectedVars, `Placeholder mismatch in ${meta.code}.${key}`);
    }
  }
});

test('package.nls*.json files match every %key% token in extension package.json', () => {
  const pkgRaw = fs.readFileSync(path.join(EXT_DIR, 'package.json'), 'utf8');
  const nlsEn = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'package.nls.json'), 'utf8'));
  const nlsZhTw = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'package.nls.zh-tw.json'), 'utf8'));
  const nlsZhCn = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'package.nls.zh-cn.json'), 'utf8'));

  const enKeys = Object.keys(nlsEn).sort();
  assert.deepEqual(Object.keys(nlsZhTw).sort(), enKeys, 'package.nls.zh-tw.json keys must match package.nls.json');
  assert.deepEqual(Object.keys(nlsZhCn).sort(), enKeys, 'package.nls.zh-cn.json keys must match package.nls.json');

  const usedTokens = Array.from(new Set([...pkgRaw.matchAll(/%([a-zA-Z0-9_.]+)%/g)].map((m) => m[1]))).sort();
  assert.ok(usedTokens.length >= 15);
  for (const token of usedTokens) {
    assert.ok(nlsEn[token], `Missing %${token}% in package.nls.json`);
    assert.ok(nlsZhTw[token], `Missing %${token}% in package.nls.zh-tw.json`);
    assert.ok(nlsZhCn[token], `Missing %${token}% in package.nls.zh-cn.json`);
  }
});

test('/help includes /lang and /remote_mode built-in prompts omit shorten-reply instructions', () => {
  for (const meta of SUPPORTED_LOCALES) {
    const help = LOCALE_CATALOG[meta.code]['bot.help.body'];
    assert.ok(help.includes('/lang'), `${meta.code} /help must include /lang`);

    const remotePrompt = LOCALE_CATALOG[meta.code]['bot.rmode.defaultRemote'];
    assert.ok(!/簡短|精簡回覆|keep.*short|brief replies/i.test(remotePrompt));
  }
});
