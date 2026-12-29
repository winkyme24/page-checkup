#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { configFor } from '../src/config.js';
import { message } from '../src/messages.js';
import { audit, exitCode } from '../src/audit.js';
import { interruptionLines, writeReport } from '../src/report.js';

const args = process.argv.slice(2);
let lang = args.includes('--lang=zh') || args.some((arg,i) => arg === '--lang' && args[i+1] === 'zh') ? 'zh' : 'en';
let settings;
let target;
let out;
try {
  const {values,positionals} = parseArgs({
    args,allowPositionals:true,
    options:{help:{type:'boolean',short:'h'},out:{type:'string'},config:{type:'string'},lang:{type:'string'}},
  });
  if (values.help || !args.length) {
    console.log(message(lang,'help'));
    process.exit(0);
  }
  if (positionals.length !== 1) throw new Error(message(lang,'help'));
  [target] = positionals;
  out = resolve(values.out ?? 'page-checkup-report');
  settings = await configFor(values.config,values.lang);
  lang = settings.lang;
} catch (error) {
  const generic = lang === 'zh' && (error.code?.startsWith('ERR_PARSE_ARGS') || error instanceof SyntaxError);
  console.error(message(lang,'invalid')+' · '+(generic ? message(lang,'help') : error.message));
  process.exit(2);
}

try {
  const results = await audit(target,settings);
  await writeReport(out,results);
  console.log(message(lang,'saved')+' '+out);
  const interruptions = interruptionLines(results.report);
  if (interruptions.length) console.error(message(lang,'affectedChecks')+' · '+interruptions.join(' / '));
  process.exitCode = exitCode(results.report);
} catch (error) {
  console.error(message(lang,'cliError')+' · '+error.message);
  process.exitCode = 2;
}
