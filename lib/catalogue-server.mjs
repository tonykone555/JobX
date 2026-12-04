import initial from '../data/catalogue.json';
import {SNAPSHOT} from './catalogue-data.mjs';
let current=initial,refreshAt=0,pending;
export async function catalogue(){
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
