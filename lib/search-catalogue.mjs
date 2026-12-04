import {DatabaseSync} from 'node:sqlite';
import {canonical} from './catalogue-data.mjs';
let cache;
const token=(t,n=90)=>typeof t==='string'?t.trim().toLowerCase().slice(0,n):'';
const stop=new Set(['a','an','and','for','i','in','jobs','me','of','or','please','remote','show','the','to','want','with','find','work']);
export function searchCatalogue(snapshot,{query='',filters={},category='All'}={},now=Date.now()){
 const {checkedAt,jobs}=snapshot??{};
 if(!Array.isArray(jobs)||!Number.isFinite(Date.parse(checkedAt))||Date.parse(checkedAt)>now+300000||now-Date.parse(checkedAt)>72*3600000)
  return {jobs:[],total:0,source:'Jobicy',warning:'The catalogue has not been refreshed recently. Stale listings are hidden.'};
 if(cache?.snapshot!==snapshot){
  cache?.db.close();
  const db=new DatabaseSync(':memory:');
  db.exec('CREATE TABLE jobs (id TEXT PRIMARY KEY, title TEXT, searchable TEXT, skills TEXT, category TEXT, level TEXT, location TEXT, pay_type TEXT, pay_min REAL, pay_max REAL, currency TEXT, expiry TEXT, posted TEXT, item TEXT); CREATE INDEX jobs_posted ON jobs(posted DESC);');
  const insert=db.prepare('INSERT OR IGNORE INTO jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  db.exec('BEGIN');
  for(const j of jobs.slice(0,2500)){
   if(j?.source!=='Jobicy'||j.status!=='active'||!canonical(j.url)||!j.title||!/^jobicy:\d+$/.test(j.id)||!Number.isFinite(Date.parse(j.publishedAt)))continue;
   const skills=Array.isArray(j.skills)?j.skills:[], search=[j.title,j.company,j.description,skills.join(' '),(j.industry||[]).join(' '),j.location].join(' ');
   insert.run(j.id,token(j.title,300),token(search,30000),token(skills.join(' '),1500),token(j.category),token(j.level),token(j.location),token(j.type),
    Number.isFinite(j.salaryMin)?j.salaryMin:null,Number.isFinite(j.salaryMax)?j.salaryMax:null,j.currency??null,j.expiresAt??null,j.publishedAt,JSON.stringify(j));
  }
  db.exec('COMMIT');cache={snapshot,db};
 }
 let f=filters,where=['(expiry IS NULL OR expiry > ?)'],args=[new Date(now).toISOString()],notes=[];
 function exact(col,v){if(v&&v!=='all'){where.push(col+' = ?');args.push(v)}}
 function contains(col,v){where.push('instr('+col+', ?) > 0');args.push(v)}
 exact('category',token(f.category??category));exact('level',token(f.experience));exact('pay_type',token(f.type));
 const loc=token(f.location);if(loc){where.push("(instr(location, ?) > 0 OR location IN ('anywhere','worldwide'))");args.push(loc)}
 for(const s of token(f.skills,250).split(',').map(x=>x.trim()).filter(Boolean).slice(0,5))contains('searchable',s);
 for(const q of [...new Set(token(query,220).split(/[^\p{L}\p{N}+#.-]+/u).filter(x=>x.length>1&&!stop.has(x)))].slice(0,9))contains(f.titleOnly?'title':'searchable',q);
 const min=Number(f.min),max=Number(f.max);
 if(min>0&&max>0&&min>max)return {error:'Minimum cannot exceed maximum.'};
 if(min>0||max>0){if(!['hourly','fixed'].includes(token(f.type)))return {error:'Choose Fixed or Hourly before setting a budget.'};
  where.push("currency = 'USD'");if(min>0){where.push('coalesce(pay_max,pay_min) >= ?');args.push(min)}if(max>0){where.push('coalesce(pay_min,pay_max) <= ?');args.push(max)}
  notes.push('Budget filters use disclosed USD amounts only.');
 }
 if(token(f.competition)&&token(f.competition)!=='all')notes.push('Jobicy does not report proposal counts, so it cannot verify this competition filter.');
 if(f.verified)notes.push('Jobicy does not report verified payment.');
 if([f.duration,f.workload].some(x=>token(x)&&token(x)!=='all'))notes.push('Jobicy does not report project duration or weekly workload.');
 if(['client rating','client spending'].includes(token(f.sort)))notes.push('Jobicy does not report client rating or spending; results are newest first.');
 if((token(f.competition)&&token(f.competition)!=='all')||f.verified||[f.duration,f.workload].some(x=>token(x)&&token(x)!=='all'))return {jobs:[],total:0,source:'Jobicy',warning:notes.join(' ')};
 const clause=where.join(' AND ');
 const total=cache.db.prepare('select count(*) as n from jobs where '+clause).get(...args).n;
 const results=cache.db.prepare('select item from jobs where '+clause+' order by posted DESC,id DESC limit 100').all(...args).map(x=>JSON.parse(x.item));
 return {jobs:results,total,source:'Jobicy',checkedAt,warning:notes.join(' ')};
}
