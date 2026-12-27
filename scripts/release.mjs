/** Portfolio release contract v1. Production workflows only; no version commits. */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const shaPattern = /^[a-f0-9]{40}$/;
const kinds = ['feature', 'improvement', 'fix'];
const marker = '<!-- portfolio-release-v1:';
const planPath = '.release-plan.json';
const fail = message => { throw new Error(message); };
const git = (...args) => execFileSync('git', args, {encoding:'utf8', maxBuffer: 16 * 1024 * 1024}).trim();
const gh = (...args) => execFileSync('gh', args, {encoding:'utf8', maxBuffer: 16 * 1024 * 1024, stdio:['ignore','pipe','inherit']});
const api = path => JSON.parse(gh('api', '--paginate', '--slurp', path)).flat();
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const runSha = () => {
  const head = git('rev-parse', 'HEAD');
  if (!shaPattern.test(head) || head !== process.env.GITHUB_SHA) fail('Selected checkout is not the workflow commit');
  return head;
};
const compare = (a,b) => {
  const x=a.split('.').map(Number), y=b.split('.').map(Number);
  return (x[0]-y[0]) || (x[1]-y[1]) || (x[2]-y[2]);
};
export function nextVersion(previous, messages, notes=[]) {
  if (!semver.test(previous)) fail('Invalid baseline version');
  const [major, minor, patch] = previous.split('.').map(Number);
  // A breaking change or explicit release! is intentional, including v1 readiness.
  if (messages.some(m => /^(?:\w+)(?:\([^\n)]+\))?!: /.test(m.trimStart()) || /^BREAKING[ -]CHANGE: /m.test(m))) return [major+1,0,0].join('.');
  if (messages.some(m => /^feat(?:\([^\n)]+\))?: /.test(m.trimStart())) || notes.some(n=>n.type==='feature')) return [major,minor+1,0].join('.');
  return [major,minor,patch+1].join('.');
}
function plain(value, max) {
  return typeof value==='string' && value===value.trim() && value.length>0 && value.length<=max &&
    !/[\u0000-\u001f\u007f<>]/.test(value) && !/https?:\/\/|\[[^\]]+\]\(|@\w|\b[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY)\s*[:=]/i.test(value);
}
export function parseNote(data) {
  if (!data || Object.keys(data).sort().join(',')!=='summary,type' || !kinds.includes(data.type) || !plain(data.summary,240))
    fail('Release note must contain only type (feature/improvement/fix) and a short plain-language summary');
  return {type:data.type,summary:data.summary};
}
export function parseRoadmap(issue) {
  if (!issue || issue.pull_request || !issue.labels?.some(l=>l.name==='public-roadmap') || issue.state!=='open') return null;
  const body = typeof issue.body==='string' ? issue.body : '';
  const matches=[...body.matchAll(/<!-- public-roadmap\s*\n([\s\S]*?)\n-->/g)];
  if(matches.length!==1) return null;
  try {
    const x=JSON.parse(matches[0][1]);
    if(!x || Object.keys(x).sort().join(',')!=='status,summary,title' || !['planned','in-development'].includes(x.status) || !plain(x.title,80) || !plain(x.summary,240)) return null;
    return {title:x.title,summary:x.summary,status:x.status};
  } catch { return null; }
}
export function parseEntry(body, expected) {
  if (typeof body!=='string') return null;
  const matches=[...body.matchAll(/<!-- portfolio-release-v1:([A-Za-z0-9+/=]+) -->/g)];
  if(matches.length!==1) return null;
  try {
    const x=JSON.parse(Buffer.from(matches[0][1],'base64').toString('utf8'));
    if(x.version!==expected || !semver.test(x.version) || !/^\d{4}-\d{2}-\d{2}$/.test(x.date) || !Array.isArray(x.notes) || x.notes.length>100) return null;
    return {version:x.version,date:x.date,notes:x.notes.map(parseNote)};
  } catch { return null; }
}
export function releaseBody(entry) {
  const titles={feature:'New features',improvement:'Improvements',fix:'Fixes'};
  // Escape Markdown so the explicitly approved plain text cannot create links or mentions.
  const escape = s => s.replace(/[\\`*_{}\[\]()#+.!|~-]/g, '\\$&');
  const sections=kinds.flatMap(type=>{
    const notes=entry.notes.filter(n=>n.type===type);
    return notes.length ? ['## '+titles[type],...notes.map(n=>'- '+escape(n.summary)),''] : [];
  });
  return (sections.length?sections.join('\n'):'Maintenance release.\n')+'\n'+marker+Buffer.from(JSON.stringify(entry)).toString('base64')+' -->\n';
}
function gitPaths(...args) {
  const output=execFileSync('git',args,{maxBuffer:16*1024*1024}).toString('utf8');
  return output.split('\0').filter(Boolean);
}
function noteFiles(base) {
  return (base ? gitPaths('diff','--no-renames','--diff-filter=A','--name-only','-z',base,'HEAD','--','release-notes/') : gitPaths('ls-files','-z','release-notes/'))
    .filter(p=>p!=='release-notes/README.md');
}
function notesFor(base) {
  const paths=noteFiles(base);
  if (paths.length>100) fail('Too many notes for one release');
  const notes=paths.map(p=>{
    if(!/^release-notes\/[a-z0-9][a-z0-9-]{1,100}\.json$/.test(p)) fail('Invalid note filename: '+p);
    if(!existsSync(p)) fail('Missing note: '+p);
    return parseNote(readJson(p));
  });
  return [...new Map(notes.map(n=>[n.type+':'+n.summary,n])).values()];
}
function at(ref,p) {
  try {return JSON.parse(git('show',ref+':'+p));}
  catch {fail('Cannot parse '+ref+':'+p);}
}
export function checkChanges(base) {
  const point=git('merge-base',base,'HEAD');
  const changed=gitPaths('diff','--no-renames','--name-only','-z',point,'HEAD');
  const modified=gitPaths('diff','--no-renames','--diff-filter=MDRT','--name-only','-z',point,'HEAD');
  for (const p of modified.filter(p=>/^release-notes\//.test(p) && p!=='release-notes/README.md')) fail('Published notes are append-only: '+p);
  for(const p of changed.filter(p=>/(^|\/)(package|package-lock)\.json$/.test(p) && existsSync(p))) {
    // New packages can declare an initial version; existing manifests cannot be bumped.
    if(!modified.includes(p)) continue;
    const before=at(point,p), after=readJson(p);
    if(before.version!==after.version || before.packages?.['']?.version!==after.packages?.['']?.version)
      fail('Do not change the package version: '+p+'; the release pipeline assigns it.');
  }
  notesFor(point);
}
function tagged(prefix) {
  return git('tag','--list',prefix+'*').split('\n').filter(t=>t.startsWith(prefix)&&semver.test(t.slice(prefix.length)))
    .sort((a,b)=>compare(b.slice(prefix.length),a.slice(prefix.length)));
}
function ancestor(a,b) {
  try {git('merge-base','--is-ancestor',a,b);return true;} catch{return false;}
}
function tagSha(tag) {return git('rev-list','-n','1',tag);}
function getReleases(repo) {return api('repos/'+repo+'/releases?per_page=100');}
function validPlan(plan) {
  if(!plan || !['v','api-v'].includes(plan.prefix) || !semver.test(plan.manifest?.version) ||
     !shaPattern.test(plan.manifest?.build) || plan.tag!==plan.prefix+plan.manifest.version ||
     plan.entry?.version!==plan.manifest.version) fail('Invalid release plan');
  const e=parseEntry(releaseBody(plan.entry),plan.entry.version);
  if(!e)fail('Invalid release notes');
  return plan;
}
function loadPlan() {
  return validPlan(process.env.RELEASE_PLAN ? JSON.parse(Buffer.from(process.env.RELEASE_PLAN,'base64').toString('utf8')) : readJson(planPath));
}
function savePlan(plan) {
  writeFileSync(planPath,JSON.stringify(plan)+'\n');
  if(process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,'plan='+Buffer.from(JSON.stringify(plan)).toString('base64')+'\n');
}
function prepare({prefix='v',frontend=false,baseline}={}) {
  const head=runSha(), repo=process.env.GITHUB_REPOSITORY;
  if(!repo) fail('Missing GITHUB_REPOSITORY');
  const tags=tagged(prefix), top=tags[0];
  if(top && !ancestor(tagSha(top),head)) fail('Stale or divergent deployment; refusing to overwrite newer release');
  const releases=getReleases(repo).filter(r=>!r.draft&&!r.prerelease && typeof r.tag_name==='string' && r.tag_name.startsWith(prefix) && semver.test(r.tag_name.slice(prefix.length)));
  const sameTag=top && tagSha(top)===head?top:null;
  const base=sameTag?tags[1]:top;
  const publishedSame=sameTag && releases.find(r=>r.tag_name===sameTag);
  if(base) checkChanges(base);
  const notes=notesFor(base);
  const previous=base?base.slice(prefix.length):(baseline||readJson('package.json').version);
  const messages=git('log','--format=%B%x00',...(base?[base+'..HEAD']:['-1','HEAD'])).split('\0');
  const version=sameTag?sameTag.slice(prefix.length):nextVersion(previous,messages,notes);
  const date=git('show','-s','--format=%cs','HEAD');
  const entry=(publishedSame && parseEntry(publishedSame.body,version))||{version,date,notes};
  const history=[entry,...releases.filter(r=>r.tag_name!==prefix+version).map(r=>parseEntry(r.body,r.tag_name.slice(prefix.length))).filter(Boolean)
    .sort((a,b)=>compare(b.version,a.version))].slice(0,50);
  const roadmap=frontend?api('repos/'+repo+'/issues?state=open&labels=public-roadmap&per_page=100').map(parseRoadmap).filter(Boolean).slice(0,25):[];
  const manifest={version,build:head,history,roadmap};
  while (Buffer.byteLength(JSON.stringify(manifest))>250_000 && history.length>1) history.pop();
  const plan={tag:prefix+version,prefix,entry,manifest};
  savePlan(plan);
  console.log('Prepared '+plan.tag+' ('+head+')');
}
async function verify(plan, url) {
  // GitHub Pages can report deployment complete before the custom domain propagates.
  const origin=new URL(url);
  if(origin.protocol!=='https:') fail('Production URL must use HTTPS');
  const target=new URL('version.json',origin.href.endsWith('/')?origin.href:origin.href+'/');
  for (let attempt=0;attempt<12;attempt++) {
    try {
      target.searchParams.set('check',Date.now().toString());
      const res=await fetch(target,{cache:'no-store',signal:AbortSignal.timeout(10000)});
      const value=res.ok?await res.json():null;
      if(value?.version===plan.manifest.version && value?.build===plan.manifest.build &&
         JSON.stringify(value.history)===JSON.stringify(plan.manifest.history) &&
         JSON.stringify(value.roadmap)===JSON.stringify(plan.manifest.roadmap)) {
        console.log('Verified live release '+plan.tag+' at '+origin.origin);
        return;
      }
    } catch { /* Wait for propagation within bounded timeout. */ }
    if(attempt<11) await new Promise(r=>setTimeout(r,5000));
  }
  fail('Production manifest did not match the exact release plan');
}
function publish(plan) {
  const head=runSha(), repo=process.env.GITHUB_REPOSITORY;
  if(plan.manifest.build!==head) fail('Plan does not match checkout');
  const tags=tagged(plan.prefix), top=tags[0];
  if(top && (!ancestor(tagSha(top),head) || compare(top.slice(plan.prefix.length),plan.manifest.version)>0)) fail('Stale release plan');
  if(tags.includes(plan.tag) && tagSha(plan.tag)!==head) fail('Release tag points to a different commit');
  const existing=getReleases(repo).find(r=>r.tag_name===plan.tag);
  if(existing) {
    if(existing.draft || existing.prerelease || !tags.includes(plan.tag)) fail('Unexpected pre-existing release; investigate');
    const previous=parseEntry(existing.body,plan.entry.version);
    if(JSON.stringify(previous)!==JSON.stringify(plan.entry)) fail('Existing release notes differ');
    console.log('Release already published: '+plan.tag);
    return;
  }
  const input={tag_name:plan.tag,target_commitish:head,name:plan.tag,body:releaseBody(plan.entry),draft:false,prerelease:false,make_latest:plan.prefix==='v'?'true':'false'};
  execFileSync('gh',['api','--method','POST','repos/'+repo+'/releases','--input','-'],{input:JSON.stringify(input),encoding:'utf8',stdio:['pipe','ignore','inherit']});
  console.log('Published '+plan.tag+' for '+head);
}
async function cli() {
  const [cmd,arg1,arg2,arg3]=process.argv.slice(2);
  if(cmd==='check') checkChanges(arg1);
  else if(cmd==='prepare') prepare({prefix:arg1||'v',frontend:arg2==='frontend',baseline:arg3});
  else if(cmd==='manifest') console.log(JSON.stringify(loadPlan().manifest));
  else if(cmd==='verify') await verify(loadPlan(),arg1);
  else if(cmd==='publish') publish(loadPlan());
  else fail('Usage: release.mjs check BASE | prepare [v|api-v] [frontend|api] [baseline] | manifest | verify URL | publish');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await cli();
