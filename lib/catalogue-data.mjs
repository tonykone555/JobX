export const FEED = 'https://jobicy.com/api/jobs';
export const SNAPSHOT = 'https://github.com/tonykone555/JobX/releases/download/jobx-catalogue/catalogue.json';
const ENTITY = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',hellip:'…',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',euro:'€',pound:'£',bull:'•'};
export function plain(value, max=24000){
 return String(value??'').slice(0,max*2).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
 .replace(/<li\b[^>]*>/gi,'\n• ').replace(/<\/(p|h[1-6]|li|div|section|tr)>|<br\s*\/?>/gi,'\n')
 .replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
   if(key[0]!=='#')return ENTITY[key.toLowerCase()]??all;
   const code=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
   return code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):all;
 }).replace(/[\t\r ]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim().slice(0,max);
}
export function canonical(value){
 try {let u=new URL(value);return u.protocol==='https:'&&u.hostname==='jobicy.com'&&!u.port&&!u.username&&!u.password&&/^\/jobs\/[\w-]+\/?$/.test(u.pathname)?'https://jobicy.com'+u.pathname:null}catch{return null}
}
const rules=[
 ['Virtual Assistance',/virtual assistant|administrative assistant|executive assistant|administration/],
 ['Video & Content',/video|motion graphics|videograph|content creat/],
 ['Writing',/translat|proofread|writer|writing|edit(or|orial)|locali[sz]/],
 ['Support',/customer (success|support|service)|technical support|help desk/],
 ['Research',/data entry|research|data & analytics/],
 ['Marketing',/market|e.commerce|seo|paid social/],
 ['Design',/design|architect|creative/],
 ['AI & Tech',/software|engineer|\bai\b|machine learning|developer|information technology|data scien/]
];
export function normalize(raw,now=Date.now()){
 if(!raw?.jobTypeSlugs?.some?.(x=>['contract','freelance'].includes(x)))return null;
 const id=String(raw.id),url=canonical(raw.url),title=plain(raw.jobTitle,220),description=plain(raw.jobDescription||raw.jobExcerpt),publishedAt=Date.parse(raw.pubDate);
 const expires=Date.parse(raw.expiryDate);
 if(!/^\d{1,15}$/.test(id)||!url||!title||!description||!Number.isFinite(publishedAt)||publishedAt>now+300000||now-publishedAt>8*86400000||(Number.isFinite(expires)&&expires<=now))return null;
 const industry=(raw.jobIndustry||[]).map(x=>plain(x,100)).slice(0,8),label=plain(raw.jobLevel,70);
 const category=rules.find(([,r])=>r.test(title.toLowerCase()))?.[0]??rules.find(([,r])=>r.test(industry.join(' ').toLowerCase()))?.[0]??'Other';
 const level=/junior|entry|intern/i.test(label)?'Beginner':/mid|intermediate/i.test(label)?'Intermediate':/senior|lead|expert|executive/i.test(label)?'Expert':label||'Not specified';
 const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>0?x:null;
 const currency=/^[A-Z]{3}$/.test(raw.salaryCurrency)?raw.salaryCurrency:null;
 const salaryMin=num(raw.salaryMin),salaryMax=num(raw.salaryMax);
 const period=plain(raw.salaryPeriod,40).toLowerCase();
 const pay=currency&&(salaryMin||salaryMax)?currency+' '+[salaryMin,salaryMax].filter((x,i,a)=>x!=null&&a.indexOf(x)===i).map(x=>x.toLocaleString('en')).join('–')+(period?' / '+period:''):'Not specified';
 const skills=Array.isArray(raw.skills)?raw.skills.filter(x=>typeof x==='string').map(x=>plain(x,80)).filter(Boolean).slice(0,30):[];
 return {id:'jobicy:'+id,providerId:id,title,description,category,level,company:plain(raw.companyName,160),location:plain(raw.jobGeo,140),skills,
  industry,pay,salaryMin:currency?salaryMin:null,salaryMax:currency?salaryMax:null,currency,period,type:period==='hourly'?'Hourly':/^(fixed|project)$/.test(period)?'Fixed':'Contract',publishedAt:new Date(publishedAt).toISOString(),
  expiresAt:Number.isFinite(expires)?new Date(expires).toISOString():null,url,source:'Jobicy',status:'active',languages:[],tasks:[],proposals:''};
}
