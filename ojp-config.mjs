// Public proxy address only. API key stays in the Cloudflare secret.
export const OJP_PROXY_URL='https://ottertransit-ojp.kellian-duding.workers.dev';
// Keep the same accepted stop-place formats as the Worker; no geographic allowlist.
export function isOjpStation(id){
 const s=String(id??'');
 return (/^85\d{5}$/.test(s)&&Number(s.slice(2))>0)||/^ch:1:sloid:[1-9]\d{0,9}$/.test(s);
}
