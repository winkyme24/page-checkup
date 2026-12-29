import { readFile } from 'node:fs/promises';
import { message } from './messages.js';

export const checkIds = ['contrast', 'overflow', 'pointer', 'keyboard', 'startup'];
const defaults = {
  lang: 'en',
  sampleTimesMs: [0, 400, 1200, 2400],
  allowSoftwareWebGL: false,
  trustedKeyboardControls: [],
  ignore: [],
};
const severities = ['confirmed', 'review'];

export async function configFor(file, lang) {
  let value;
  try {
    value = JSON.parse(await readFile(file ?? 'page-checkup.config.json', 'utf8'));
  } catch (error) {
    if (file || error.code !== 'ENOENT') throw error;
    value = {};
  }
  const fail = key => { throw new Error(message(lang ?? value?.lang,key)); };
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !Object.hasOwn(defaults, key))) {
    fail('configKeys');
  }
  const config = { ...defaults, ...value };
  if (lang !== undefined) config.lang = lang;
  if (!['en','zh'].includes(config.lang)) fail('configLang');
  if (typeof config.allowSoftwareWebGL !== 'boolean') fail('configWebGL');
  if (!Array.isArray(config.trustedKeyboardControls) || config.trustedKeyboardControls.length > 12 ||
      config.trustedKeyboardControls.some(selector => typeof selector !== 'string' || !/^#[a-z][\w-]*$/i.test(selector))) {
    fail('configKeyboard');
  }
  const times = config.sampleTimesMs;
  if (!Array.isArray(times) || times.length < 2 || times.length > 8 ||
      times.some((ms, index) => !Number.isInteger(ms) || ms < 0 || ms > 12000 ||
        (index > 0 && ms <= times[index - 1]))) {
    fail('configTimes');
  }
  if (!Array.isArray(config.ignore)) fail('configIgnore');
  for (const rule of config.ignore) {
    if (!rule || typeof rule !== 'object' || Array.isArray(rule) ||
        Object.keys(rule).some(key => !['check','code','location','viewport','severity','reason'].includes(key)) ||
        !checkIds.includes(rule.check) || typeof rule.reason !== 'string' || !rule.reason.trim() ||
        ['code','location'].some(key => rule[key] !== undefined &&
          (typeof rule[key] !== 'string' || !rule[key].length)) ||
        (rule.viewport !== undefined && !['mobile','desktop'].includes(rule.viewport)) ||
        (rule.severity !== undefined && !severities.includes(rule.severity))) {
      fail('configRule');
    }
  }
  return config;
}

export function applyIgnores(finding, rules) {
  const rule = rules.find(rule => rule.check === finding.check &&
    ['code','location','viewport','severity'].every(key => rule[key] === undefined || rule[key] === finding[key]));
  return rule ? { ...finding, ignored: true, ignoreReason: rule.reason } : finding;
}
