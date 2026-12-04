import {catalogue} from '../../../lib/catalogue-server.mjs';
import {searchCatalogue} from '../../../lib/search-catalogue.mjs';
import {searchUpwork} from '../../../lib/upwork-search.mjs';
export const runtime='nodejs';
export async function POST(request){
 const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
 try{
  const raw=await request.text();if(raw.length>12000)return response({error:'Search is too long.'},413);
  const x=JSON.parse(raw);if(!x||typeof x!=='object'||Array.isArray(x))return response({error:'Invalid search.'},400);
  const filters=x.filters&&typeof x.filters==='object'&&!Array.isArray(x.filters)?x.filters:{};
  const query=typeof x.query==='string'?x.query.slice(0,220):'';
  const category=typeof x.category==='string'?x.category.slice(0,70):'All';
  if(x.scope==='upwork'){
   const host=(request.headers.get('host')||'').replace(/:\d+$/,'');
   const origin=request.headers.get('origin');
   if(!['127.0.0.1','localhost'].includes(host)||origin&&new URL(origin).host!==request.headers.get('host'))
    return response({error:'Private Upwork search is only available from the local preview.'},403);
   return searchUpwork({query,category,filters});
  }
  const result=searchCatalogue(await catalogue(),{query,category,filters});
  return response(result,result.error?400:200);
 }catch(e){if(e instanceof SyntaxError)return response({error:'Invalid search.'},400);return response({error:'The live catalogue is temporarily unavailable.'},503)}
}

// The same read-only catalogue used by the interface; no private gateway access.
export async function GET(request){
 try{
  const {searchParams}=new URL(request.url);
  const query=(searchParams.get('q')||'').slice(0,220);
  const category=(searchParams.get('category')||'All').slice(0,70);
  const data=searchCatalogue(await catalogue(),{query,category});
  return Response.json(data,{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'The live catalogue is temporarily unavailable.'},{status:503});}
}
