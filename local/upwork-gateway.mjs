// Personal, loopback-only MCP gateway. Run on your own computer, not on Vercel.
import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const host='127.0.0.1', port=4319, redirectUrl=new URL('http://127.0.0.1:4319/oauth/callback');
const secret=process.env.UPWORK_GATEWAY_TOKEN;
if(!secret||secret.length<32)throw Error('Set UPWORK_GATEWAY_TOKEN to a random secret of at least 32 characters.');
let info,tokens,verifier,state,authUrl,client,transport,connected=false;
const provider={
 get redirectUrl(){return redirectUrl.href},
 get clientMetadata(){return {client_name:'jobX Personal',redirect_uris:[redirectUrl.href],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'}},
 state(){state=randomBytes(32).toString('hex');return state},
 clientInformation(){return info},saveClientInformation(v){info=v},
 tokens(){return tokens},saveTokens(v){tokens=v},
 redirectToAuthorization(u){authUrl=u.href;console.log('Open this Upwork sign-in URL in your browser: '+authUrl)},
 saveCodeVerifier(v){verifier=v},codeVerifier(){return verifier},
 invalidateCredentials(scope){if(scope==='all'||scope==='client')info=undefined;if(scope==='all'||scope==='tokens')tokens=undefined;if(scope==='all'||scope==='verifier')verifier=undefined}
};
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
function authenticated(req){const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+secret);return a.length===b.length&&timingSafeEqual(a,b)}
function unpack(result){if(result.isError)throw Error('Upwork tool returned an error');if(result.structuredContent)return result.structuredContent;for(const c of result.content||[]){if(c.type==='text'){try{return JSON.parse(c.text)}catch{}}}throw Error('Unexpected MCP tool response')}
async function connect(){client=new Client({name:'jobx-personal',version:'0.1.0'});transport=new StreamableHTTPClientTransport(new URL('https://mcp.upwork.com/mcp'),{authProvider:provider});try{await client.connect(transport);connected=true;console.log('Upwork MCP connected')}catch(e){if(!authUrl)throw e;console.log('Awaiting Upwork OAuth sign-in')}}
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://127.0.0.1:4319');
 if(req.headers.host!=='127.0.0.1:4319')return json(res,403,{error:'Invalid host'});
 if(url.pathname==='/oauth/callback'&&req.method==='GET'){
 if(!state||url.searchParams.get('state')!==state||!url.searchParams.get('code'))return json(res,400,{error:'Invalid OAuth callback'});
 state=undefined;await transport.finishAuth(url.searchParams.get('code'));authUrl=undefined;await connect();return json(res,200,{connected,message:'Return to your local jobX window.'});
 }
 if(url.pathname!=='/search'||req.method!=='POST'||!authenticated(req))return json(res,403,{error:'Forbidden'});
 if(!connected)return json(res,503,{error:'Complete Upwork sign-in in the local gateway terminal.'});
 let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>16000)return json(res,413,{error:'Request too large'})}
 const body=JSON.parse(raw);if(body.action!=='search')return json(res,400,{error:'Only read-only search is supported'});
 const {tools}=await client.listTools();if(!tools.some(t=>t.name==='list_accounts')||!tools.some(t=>t.name==='find_jobs'))return json(res,503,{error:'Full tool list mode is required.'});
 const accounts=unpack(await client.callTool({name:'list_accounts',arguments:{}}));const account=accounts.accounts?.find(a=>a.role==='TALENT');if(!account)return json(res,403,{error:'No freelancer account available'});
 const allowed=['query','title','category','subcategory','job_type','experience_level','budget_min','budget_max','rate_min','rate_max','skills','proposals_min','proposals_max','verified_payment_only','location','duration','workload','sort'];
 const params=Object.fromEntries(Object.entries(body.params||{}).filter(([k])=>allowed.includes(k)));params.limit=10;params.include_full_details=true;
 const data=unpack(await client.callTool({name:'find_jobs',arguments:{action:'search',org_uid:account.org_uid,params}}));
 if(!Array.isArray(data.jobs))return json(res,502,{error:'Unexpected job response'});
 return json(res,200,{jobs:data.jobs.map(j=>({id:j.id,title:j.title,pay:j.budget? '$'+j.budget:'Not specified',category:j.category||'Other',level:({entry_level:'Beginner',intermediate:'Intermediate',expert:'Expert'})[j.experience_level]||'Not specified',languages:[],description:String(j.description||j.description_snippet||'').replace(/<\/?untrusted_participant_content>/g,''),tasks:[],proposals:j.proposals_tier||String(j.proposal_count??''),url:j.url})),warning:[data.warning,data.job_activity_note].filter(Boolean).join(' ')});
 }catch(e){console.error('Gateway request failed:',e.name);return json(res,502,{error:'Local MCP request failed; check the terminal.'})}});
server.listen(port,host,()=>connect().catch(e=>console.error('MCP initialization failed:',e.message)));
