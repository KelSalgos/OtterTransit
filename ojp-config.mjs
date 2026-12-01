// Public proxy address only. API key stays in the Cloudflare secret.
export const OJP_PROXY_URL='https://ottertransit-ojp.kellian-duding.workers.dev';
export const OJP_PILOT_STATIONS=Object.freeze(['8587255','8592374','8504100']);
export const isOjpPilotStation=id=>OJP_PILOT_STATIONS.includes(String(id));
