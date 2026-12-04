import Discover from './discover';
import {catalogue} from '../lib/catalogue-server.mjs';
import {searchCatalogue} from '../lib/search-catalogue.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export default async function Page(){
 let result;
 try{result=searchCatalogue(await catalogue());}
 catch{result={jobs:[],warning:'The live catalogue is temporarily unavailable.'};}
 return <Discover initialJobs={result.jobs} initialWarning={result.warning}/>;
}
