import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {FEED,SNAPSHOT,normalize} from '../lib/catalogue-data.mjs';
const arg=process.argv[2]||'data/catalogue.json';
let last=0;
async function get(url,optional=false){
 if(url.startsWith(FEED)){await wait(Math.max(0,last+1150-Date.now()));last=Date.now()}
 const r=await fetch(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(20000)});
 if(optional&&r.status===404)return null;
 if(!r.ok)throw Error('Source HTTP '+r.status+(r.headers.has('retry-after')?' (Retry-After '+r.headers.get('retry-after')+')':''));
 return r.json();
}
let result={retrieved:0,imported:0,updated:0,rejected:0,closed:0,unknown:0,active:0};
async function main(){
 const previous=process.env.JOBX_REFRESH_REMOTE==='1'?await get(SNAPSHOT,true)??JSON.parse(await readFile('data/catalogue.json','utf8')):await readFile(arg,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
 const rows=new Map((previous?.jobs??[]).map(p=>[p.providerId,p])), seen=new Set(), candidates=new Map();
 let cursor;
 for(let page=0;page<10;page++){
  const url=new URL(FEED);url.searchParams.set('count','100');if(cursor)url.searchParams.set('cursor',cursor);
  const body=await get(url.href);if(!Array.isArray(body.jobs)||body.success===false)throw Error('Unexpected feed response');
  for(const raw of body.jobs){
   if(seen.has(raw.id))continue;seen.add(raw.id);result.retrieved++;
   let row=normalize(raw);
   if(!row){result.rejected++;continue}
   candidates.set(row.providerId,row);
  }
  if(!body.hasMore||!body.nextCursor||body.nextCursor===cursor||candidates.size>=100)break;
  cursor=body.nextCursor;
 }
 const keys=[...new Set([...candidates.keys(),...rows.keys()])], states=new Map();
 for(let i=0;i<keys.length;i+=100){
  const u=new URL(FEED+'/status');u.searchParams.set('ids',keys.slice(i,i+100).join(','));
  let s=await get(u.href);if(!Array.isArray(s.jobs)||s.success===false)throw Error('Unexpected availability response');
  for(const row of s.jobs)if(['active','closed','unknown'].includes(row.status))states.set(String(row.id),row.status);
 }
 const now=new Date().toISOString();
 for(const id of keys){
  const prior=rows.get(id),newRow=candidates.get(id),s=states.get(id)??'unknown';
  if(s==='closed')result.closed++;
  if(s==='unknown')result.unknown++;
  if(!prior&&s!=='active'){result.rejected++;continue}
  const out={...(newRow??prior),status:s,checkedAt:now};
  if(out.expiresAt&&out.expiresAt<=now)out.status='closed';
  if(!prior)result.imported++;
  else if(JSON.stringify({...prior,checkedAt:now})!==JSON.stringify(out))result.updated++;
  rows.set(id,out);
 }
 const jobs=[...rows.values()].filter(x=>Date.parse(x.publishedAt)>Date.now()-30*86400000).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));
 result.active=jobs.filter(j=>j.status==='active').length;
 const snapshot={source:'Jobicy',checkedAt:now,result,jobs};
 await mkdir(dirname(arg),{recursive:true});await writeFile(arg,JSON.stringify(snapshot));
 console.log(JSON.stringify({ok:true,checkedAt:now,...result}));
}
main().catch(e=>{console.error(JSON.stringify({ok:false,error:e.message,...result}));process.exitCode=1;});
