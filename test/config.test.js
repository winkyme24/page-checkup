import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { exitCode } from '../src/audit.js';
import { applyIgnores, configFor } from '../src/config.js';

test('ignore rules require reasons, match exactly and preserve evidence', async t => {
  const root = await mkdtemp(join(tmpdir(),'checkup-config-'));
  t.after(() => rm(root,{force:true,recursive:true}));
  const file = join(root,'settings.json');
  const ignore = [{ check:'overflow',location:'#demo:stage',viewport:'mobile',reason:'' }];
  await writeFile(file,JSON.stringify({ lang:'zh',ignore }));
  await assert.rejects(configFor(file), /忽略规则/);
  ignore[0].reason = 'Intentionally broken fixture.';
  await writeFile(file,JSON.stringify({ lang:'zh',ignore }));
  const config = await configFor(file,'en');
  assert.equal(config.lang,'en');
  const finding = {check:'overflow',location:'#demo:stage',viewport:'mobile',severity:'confirmed'};
  const ignored = applyIgnores(finding,config.ignore);
  assert.deepEqual(ignored,{...finding,ignored:true,ignoreReason:ignore[0].reason});
  assert(!applyIgnores({...finding,location:'#demo:stage-copy'},config.ignore).ignored);
  assert.equal(exitCode({viewports:[{findings:[ignored]}]}),0);
  assert.equal(exitCode({viewports:[{findings:[finding]}]}),1);
  assert.equal(exitCode({viewports:[{findings:[finding],incomplete:true}]}),2);
});
