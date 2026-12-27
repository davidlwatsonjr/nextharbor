import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './release-history.css';

type Note = { type: 'feature' | 'improvement' | 'fix'; summary: string };
type Entry = { version: string; date: string; notes: Note[] };
type Roadmap = { title: string; summary: string; status: 'planned' | 'in-development' };
type Release = {version: string; build: string; history?: unknown; roadmap?: unknown};
const groups = [['feature','New features'],['improvement','Improvements'],['fix','Fixes']] as const;
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value==='object';
const shortText = (value: unknown, max: number): value is string => typeof value==='string' && value.length>0 && value.length<=max;
function isNote(value: unknown): value is Note {
  return isObject(value) && groups.some(([type])=>type===value.type) && shortText(value.summary,240);
}
function isEntry(value: unknown): value is Entry {
  return isObject(value) && typeof value.version==='string' && /^\d+\.\d+\.\d+$/.test(value.version) &&
    typeof value.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    Array.isArray(value.notes) && value.notes.length<=100 && value.notes.every(isNote);
}
function isRoadmap(value: unknown): value is Roadmap {
  return isObject(value) && shortText(value.title,80) && shortText(value.summary,240) &&
    (value.status==='planned' || value.status==='in-development');
}
export function ReleaseHistory({ release, pending=false, disabled=false }: {release: Release; pending?: boolean; disabled?: boolean}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  const title=useId();
  const history=Array.isArray(release.history)?release.history.filter(isEntry).slice(0,50):[];
  const roadmap=Array.isArray(release.roadmap)?release.roadmap.filter(isRoadmap).slice(0,25):[];
  const entries=pending?history.filter(entry=>entry.version===release.version):history;
  return <>
    <button ref={opener} type="button" className={pending?'':'release-history-link'} aria-haspopup="dialog"
      disabled={disabled} onClick={()=>dialog.current?.showModal()}>What's New</button>
    {createPortal(<dialog ref={dialog} className="release-history-dialog" aria-labelledby={title}
      onClose={()=>opener.current?.focus()}>
      <header className="release-history-header">
        <h2 id={title}>{pending?'What’s new in v'+release.version:"What's New"}</h2>
        <button type="button" onClick={()=>dialog.current?.close()} autoFocus>Close</button>
      </header>
      <div className="release-history-scroll">
        {entries.length===0?<p>No release notes are available for this build.</p>:entries.map((entry,i)=>
          <section key={entry.version} className="release-history-entry">
            <h3>v{entry.version}{!pending&&i===0&&entry.version===release.version?' · Current version':''}</h3>
            <time dateTime={entry.date}>{entry.date}</time>
            {entry.notes.length===0?<p>Maintenance release.</p>:groups.map(([type,label])=>{
              const notes=entry.notes.filter(n=>n.type===type);
              return notes.length>0?<div key={type}><h4>{label}</h4><ul>{notes.map((note,j)=><li key={j}>{note.summary}</li>)}</ul></div>:null;
            })}
          </section>)}
        {!pending&&<section className="release-history-roadmap">
          <h3>Coming Soon</h3>
          {roadmap.length===0?<p>No public roadmap items announced yet.</p>:roadmap.map((item,i)=>
            <article key={i}><h4>{item.title}</h4><p className="release-roadmap-status">{item.status==='in-development'?'In development':'Planned'}</p><p>{item.summary}</p></article>)}
          {roadmap.length>0&&<p className="release-roadmap-status">Plans may change as development progresses.</p>}
        </section>}
      </div>
    </dialog>,document.body)}
  </>;
}
