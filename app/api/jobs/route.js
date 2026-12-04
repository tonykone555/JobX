import initial from '../../../data/catalogue.json';
import {SNAPSHOT} from '../../../lib/catalogue-data.mjs';
import {searchCatalogue} from '../../../lib/search-catalogue.mjs';
import {searchUpwork} from '../../../lib/upwork-search.mjs';
export const runtime='nodejs';
let current=initial,refreshAt=0,pending;
async function catalogue(){
 if(Date.now()<refreshAt)return current;
 if(!pending){
  pending=(async()=>{
   try{
    const r=await fetch(SNAPSHOT,{cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(!r.ok||Number(r.headers.get('content-length'))>14000000)return;
    const raw=await r.text();if(raw.length>14000000)return;
    const update=JSON.parse(raw);
    if(update?.source==='Jobicy'&&Array.isArray(update.jobs)&&Date.parse(update.checkedAt)>Date.parse(current.checkedAt)&&Date.parse(update.checkedAt)<=Date.now()+300000)current=update;
   }catch{/* Keep the last audited snapshot until its freshness limit. */}
   finally{refreshAt=Date.now()+30*60000;pending=null}
  })();
 }
 await pending;return current;
}
export async function POST(request){
 const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  const raw=await request.text();if(raw.length>12000)return response({error:'Search is too long.'},413);
  const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))return response({error:'Invalid search.'},400);
  const filters=x.filters&&typeof x.filters==='object'&&!Array.isArray(x.filters)?x.filters:{};
  const query=typeof x.query==='string'?x.query.slice(0,220):'';
  const category=typeof x.category==='string'?x.category.slice(0,70):'All';
  if(x.scope==='upwork')return searchUpwork({query,category,filters});
  const result=searchCatalogue(await catalogue(),{query,category,filters});
  return response(result,result.error?400:200);
 }catch(e){if(e instanceof SyntaxError)return response({error:'Invalid search.'},400);return response({error:'The live catalogue is temporarily unavailable.'},503)}
}
