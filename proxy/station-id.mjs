// Traditional Swiss DiDok station IDs and explicit Swiss stop-place SLOIDs.
// Reject quay/boarding-edge identifiers and non-Swiss IDs at this endpoint.
export function swissStationId(value){
 if(typeof value!=='string')return null;
 if(/^85\d{5}$/.test(value)&&Number(value.slice(2))>0)return 'ch:1:sloid:'+Number(value.slice(2));
 if(/^ch:1:sloid:[1-9]\d{0,9}$/.test(value))return value;
 return null;
}
export function cacheStation(cache,key,value,limit=256){
 cache.delete(key);
 cache.set(key,value);
 while(cache.size>limit)cache.delete(cache.keys().next().value);
}
