import test from 'node:test';
import assert from 'node:assert/strict';
import {nextVersion,parseNote,parseRoadmap,releaseBody,parseEntry,checkChanges} from './release.mjs';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

test('version policy: largest conventional change; a deployed maintenance build gets a patch',()=>{
  assert.equal(nextVersion('0.24.0',['fix: tile layout','feat: game history']),'0.25.0');
  assert.equal(nextVersion('0.24.0',['release!: production readiness']),'1.0.0');
  assert.equal(nextVersion('1.3.9',['fix: regression']),'1.3.10');
  assert.equal(nextVersion('1.3.9',['docs: instructions']),'1.3.10');
  assert.equal(nextVersion('1.3.9',['chore: merge'],[{type:'feature'}]),'1.4.0');
});
test('only curated notes survive serialization; unapproved prose and URLs do not',()=>{
  const entry={version:'1.2.3',date:'2026-12-26',notes:[{type:'fix',summary:'Fixed tile layout.'}]};
  assert.deepEqual(parseEntry(releaseBody(entry),entry.version),entry);
  assert.equal(parseEntry('Internal incident details',entry.version),null);
  assert.equal(parseEntry(releaseBody(entry),'1.2.4'),null);
  assert.throws(()=>parseNote({type:'fix',summary:'https://example.com/private'}));
  assert.throws(()=>parseNote({type:'fix',summary:'Nice',secret:'hidden'}));
});
test('only explicitly labelled, curated open roadmap items are exported',()=>{
  const item={state:'open',labels:[{name:'public-roadmap'}],body:'Private technical context\n<!-- public-roadmap\n{"title":"Friends","summary":"Play with friends.","status":"planned"}\n-->'};
  assert.deepEqual(parseRoadmap(item),{title:'Friends',summary:'Play with friends.',status:'planned'});
  assert.equal(parseRoadmap({...item,labels:[]}),null);
  assert.equal(parseRoadmap({...item,state:'closed'}),null);
  assert.equal(parseRoadmap({...item,pull_request:{}}),null);
  assert.equal(parseRoadmap({...item,body:'Internal body'}),null);
});
test('parallel feature notes and dependency edits pass; version edits and changed past notes fail',()=>{
  const dir=mkdtempSync(join(tmpdir(),'release-contract-')), orig=process.cwd();
  const run=(...args)=>execFileSync('git',args,{stdio:'pipe',encoding:'utf8'}).trim();
  try {
    process.chdir(dir);
    run('init','-q');run('config','user.email','test@example.invalid');run('config','user.name','Test');
    writeFileSync('package.json','{"version":"0.2.0","dependencies":{}}');
    writeFileSync('package-lock.json','{"version":"0.2.0","packages":{"":{"version":"0.2.0"}}}');
    mkdirSync('release-notes');writeFileSync('release-notes/prior.json','{"type":"fix","summary":"Earlier fix."}');
    run('add','.');run('commit','-qm','baseline');const base=run('rev-parse','HEAD');
    writeFileSync('package.json','{"version":"0.2.0","dependencies":{"foo":"1.0.0"}}');
    writeFileSync('release-notes/first-feature.json','{"type":"feature","summary":"First feature."}');
    writeFileSync('release-notes/second-feature.json','{"type":"feature","summary":"Second feature."}');
    run('add','.');run('commit','-qm','feat: two independent notes');
    assert.doesNotThrow(()=>checkChanges(base));
    writeFileSync('package.json','{"version":"0.3.0"}');run('add','.');run('commit','-qm','bad version');
    assert.throws(()=>checkChanges(base),/Do not change/);
    run('reset','--hard','HEAD~1');
    writeFileSync('release-notes/prior.json','{"type":"fix","summary":"Rewritten history."}');run('add','.');run('commit','-qm','bad note');
    assert.throws(()=>checkChanges(base),/append-only/);
  } finally {process.chdir(orig);rmSync(dir,{recursive:true,force:true});}
});

test('plan, publish and retry use the selected SHA and forbid stale or conflicting tags',()=>{
  const dir=mkdtempSync(join(tmpdir(),'release-lifecycle-')), orig=process.cwd();
  const script=new URL('./release.mjs',import.meta.url).pathname;
  const run=(...args)=>execFileSync('git',args,{stdio:'pipe',encoding:'utf8'}).trim();
  try {
    process.chdir(dir);run('init','-q');run('config','user.email','test@example.invalid');run('config','user.name','Test');
    mkdirSync('release-notes');mkdirSync('bin');
    writeFileSync('package.json','{"version":"0.2.0"}');
    writeFileSync('release-notes/first-feature.json','{"type":"feature","summary":"Initial feature."}');
    writeFileSync('bin/gh',`#!/usr/bin/env node
const fs=require('node:fs'),cp=require('node:child_process');
const args=process.argv.slice(2),state='mock-releases.json';
const releases=fs.existsSync(state)?JSON.parse(fs.readFileSync(state,'utf8')):[];
if(args.includes('--method')) {
 const input=JSON.parse(fs.readFileSync(0,'utf8'));
 if(process.env.MOCK_FAIL==='1')process.exit(2);
 if(releases.some(r=>r.tag_name===input.tag_name))process.exit(3);
 cp.execFileSync('git',['tag',input.tag_name,input.target_commitish]);
 releases.push(input);fs.writeFileSync(state,JSON.stringify(releases));console.log('{}');
} else if(args.some(a=>a.includes('/issues?'))) console.log('[[]]');
else console.log(JSON.stringify([releases]));
`,{mode:0o755});
    run('add','package.json','release-notes');run('commit','-qm','feat: initial');
    const first=run('rev-parse','HEAD');
    const invoke=(args,sha=run('rev-parse','HEAD'),extra={})=>execFileSync(process.execPath,[script,...args],{
      cwd:dir,encoding:'utf8',stdio:'pipe',env:{...process.env,PATH:join(dir,'bin')+':'+process.env.PATH,GITHUB_SHA:sha,GITHUB_REPOSITORY:'test/repo',...extra}
    });
    invoke(['prepare','v','frontend']);
    const plan=JSON.parse(readFileSync('.release-plan.json','utf8'));
    assert.equal(plan.tag,'v0.3.0');assert.equal(plan.manifest.build,first);assert.equal(plan.manifest.history[0].notes[0].summary,'Initial feature.');
    assert.throws(()=>invoke(['publish'],first,{MOCK_FAIL:'1'}));
    assert.equal(run('tag','--list'),'');
    invoke(['publish']);assert.equal(run('tag','--list'),'v0.3.0');
    invoke(['prepare','v','frontend']);invoke(['publish']);
    assert.equal(run('tag','--list'),'v0.3.0');
    writeFileSync('release-notes/second-fix.json','{"type":"fix","summary":"Second fix."}');
    run('add','release-notes');run('commit','-qm','fix: second fix');
    invoke(['prepare','v','frontend']);
    const second=JSON.parse(readFileSync('.release-plan.json','utf8'));
    assert.equal(second.tag,'v0.3.1');assert.equal(second.manifest.history.length,2);
    invoke(['publish']);run('checkout','--detach',first);
    assert.throws(()=>invoke(['prepare','v','frontend']),/Stale or divergent/);
  } finally {process.chdir(orig);rmSync(dir,{recursive:true,force:true});}
});
