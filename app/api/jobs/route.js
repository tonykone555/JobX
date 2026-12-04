// Server-only adapter for an independently authorized Upwork MCP gateway.
// The gateway must implement the find_jobs search contract and normalize results.
// Never expose credentials or enable shared commercial use without approval.
export async function POST(request){
 const local=process.env.NODE_ENV==="development"&&process.env.UPWORK_GATEWAY_URL==="http://127.0.0.1:4319/search";
 if((!local&&process.env.UPWORK_COMMERCIAL_AUTHORIZED!=="true")||!process.env.UPWORK_GATEWAY_URL||!process.env.UPWORK_GATEWAY_TOKEN)return Response.json({error:"Live Upwork access is not configured. You can explore the demo filters."},{status:503});
 try{
 const {query="",category="All",filters:f={}}=await request.json();
 const params={limit:10,include_full_details:true,sort:({"Newest":"recency","Client rating":"client_rating","Client spending":"client_total_charge"})[f.sort]||"recency"};
 if(typeof query==="string"&&query.trim())params[f.titleOnly?"title":"query"]=query.trim().slice(0,200);
 if(f.type==="Fixed"||f.type==="Hourly")params.job_type=f.type.toLowerCase();
 const levels={Beginner:"entry_level",Intermediate:"intermediate",Expert:"expert"};if(levels[f.experience])params.experience_level=levels[f.experience];
 const categories={Writing:"Writing",Marketing:"Sales & Marketing",Support:"Customer Service",Research:"Admin Support"};if(categories[category])params.category=categories[category];
 const min=Number(f.min),max=Number(f.max);if(min>0&&max>0&&min>max)return Response.json({error:"Minimum cannot exceed maximum."},{status:400});
 if(min>0||max>0){if(!params.job_type)return Response.json({error:"Choose Fixed or Hourly before setting a budget."},{status:400});const prefix=params.job_type==="hourly"?"rate":"budget";if(min>0)params[prefix+"_min"]=min;if(max>0)params[prefix+"_max"]=max;}
 const competition={"Fewer than 5":[0,5],"5–10":[5,10],"10–20":[10,20],"20–50":[20,50]};if(competition[f.competition])[params.proposals_min,params.proposals_max]=competition[f.competition];
 if(f.verified===true)params.verified_payment_only=true;
 if(typeof f.location==="string"&&f.location.trim())params.location=f.location.trim().slice(0,100);
 if(typeof f.skills==="string"&&f.skills.trim())params.skills=f.skills.split(",").map(x=>x.trim()).filter(Boolean).slice(0,5);
 const durations={"Less than 1 month":"less_than_1_month","1–3 months":"1_to_3_months","3–6 months":"3_to_6_months","More than 6 months":"more_than_6_months"};if(durations[f.duration]){if(params.job_type!=="hourly")return Response.json({error:"Duration requires Hourly payment type."},{status:400});params.duration=durations[f.duration];}
 const workloads={"Full time":"full_time","Part time":"part_time","As needed":"as_needed"};if(workloads[f.workload])params.workload=workloads[f.workload];
 const upstream=await fetch(process.env.UPWORK_GATEWAY_URL,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.UPWORK_GATEWAY_TOKEN},body:JSON.stringify({action:"search",params}),cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!upstream.ok)return Response.json({error:"Authorized listing provider is temporarily unavailable."},{status:502});
 const data=await upstream.json();if(!Array.isArray(data.jobs))return Response.json({error:"Listing provider returned an unsupported response."},{status:502});
 const jobs=data.jobs.slice(0,10).filter(j=>j&&typeof j.title==="string"&&j.id!=null).map(j=>{let url=null;try{const u=new URL(j.url);if(u.protocol==="https:"&&(u.hostname==="www.upwork.com"||u.hostname==="upwork.com"))url=u.href}catch{}return {id:String(j.id),title:j.title,pay:String(j.pay||"Not specified"),category:String(j.category||"Other"),level:String(j.level||"Not specified"),languages:Array.isArray(j.languages)?j.languages.filter(x=>typeof x==="string"):[],description:String(j.description||""),tasks:Array.isArray(j.tasks)?j.tasks.filter(x=>typeof x==="string"):[],proposals:String(j.proposals||""),url,source:"Upwork"}});
 return Response.json({jobs,warning:typeof data.warning==="string"?data.warning:""},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({error:"Unable to search the listing provider."},{status:502});}
}
