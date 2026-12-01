// Keep aborts distinct from provider failures. A successful empty response is
// authoritative unless the caller explicitly requests fallback on empty results.
export async function withFallback(primary,secondary,{signal,empty=false}={}){
 const check=()=>{if(signal?.aborted)throw new DOMException('Aborted','AbortError');};
 check();
 try{
  const value=await primary();check();
  if(empty&&Array.isArray(value)&&value.length===0)throw Error('Empty primary response');
  return {value,source:'OJP 2.0'};
 }catch(error){
  check();
  const value=await secondary();check();
  return {value,source:'Transport API (secours)'};
 }
}
