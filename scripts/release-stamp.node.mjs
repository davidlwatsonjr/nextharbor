import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createReleaseStamp} from './release-stamp.mjs';

test('production plan preserves the exact version, SHA, history and roadmap; stale plans fail closed', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'release-stamp-')),file=join(dir,'plan.json');
  const manifest={version:'0.3.0',build:'a'.repeat(40),history:[{version:'0.3.0',date:'2026-12-26',notes:[{type:'feature',summary:'Release notes.'}]}],roadmap:[]};
  const env={GITHUB_SHA:manifest.build,GITHUB_ACTIONS:'true',APP_RELEASE_PLAN_FILE:file};
  try {
    writeFileSync(file,JSON.stringify({manifest}));
    assert.deepEqual(createReleaseStamp('0.2.0',env),manifest);
    assert.throws(()=>createReleaseStamp('0.2.0',{...env,GITHUB_SHA:'b'.repeat(40)}),/does not match/);
    // Exercise the actual Vite adapter (including its emitted version.json) where present.
    if (existsSync(new URL('../release-config.mjs',import.meta.url))) {
      const backup=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
      Object.assign(process.env,env);
      try {
        const {releaseConfig}=await import('../release-config.mjs');
        assert.deepEqual(JSON.parse(releaseConfig.define.__APP_RELEASE__),manifest);
        let emitted;
        releaseConfig.plugins[0].generateBundle.call({emitFile(file){emitted=file;}});
        assert.equal(emitted.fileName,'version.json');
        assert.deepEqual(JSON.parse(emitted.source),manifest);
      } finally {
        for(const [key,value] of Object.entries(backup)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
      }
    }
    writeFileSync(file,JSON.stringify({manifest:{...manifest,version:'latest'}}));
    assert.throws(()=>createReleaseStamp('0.2.0',env),/does not match/);
    writeFileSync(file,'{}');
    assert.throws(()=>createReleaseStamp('0.2.0',env),/does not match/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
test('local build fallback and CI-only SHA are unchanged',()=>{
  assert.match(createReleaseStamp('0.2.0',{}).build,/^local-[a-f0-9]{16}$/);
  assert.deepEqual(createReleaseStamp('0.2.0',{GITHUB_SHA:'a'.repeat(40),GITHUB_ACTIONS:'true'}),{version:'0.2.0',build:'a'.repeat(40)});
  assert.throws(()=>createReleaseStamp('0.2.0',{GITHUB_ACTIONS:'true'}),/requires GITHUB_SHA/);
});
