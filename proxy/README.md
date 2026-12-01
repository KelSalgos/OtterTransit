# OJP proxy — pilot, disabled in production
The worker uses a single SQLite Durable Object for shared 30-second cache, concurrent-request coalescing and rolling global limits (40 upstream requests per minute, 18,000 per 24 hours). Each cache miss reserves two calls. The initial allowlist contains three tested Fribourg stops. Origin checking is not authentication; the global limits protect the key's quota even if Origin is spoofed. Limits apply to this Worker only, not the GitHub diagnostic or other uses of the key. Avoid running diagnostic loops.
 
Deployment from the repository: cd proxy; npm install; npm test; npx wrangler login; npx wrangler deploy; npx wrangler secret put OJP_API_KEY. Paste the key in the CLI secret prompt, never in a file. Confirm free plan and worker URL. CORS origin is the GitHub Pages origin. To test, use the browser console on the Pages site to fetch the deployed /board?station=8587255. Check response rows and observedAt; test other allowed stops. Direct address-bar access returns 403 by design. Only once validated, set the public HTTPS Worker URL in ojp-config.mjs and bump the service-worker cache. Remove maintenance notice after validation. Keep empty URL for rollback.

Pilot overlays OJP predictions on uniquely matched Transport API timetable rows (line, destination stop ID, scheduled minute). Existing labels, favorites, filters and TPF associations are unchanged. Unmatched or ambiguous rows retain Transport data; OJP-only trips are not yet inserted. A delayed bus must be present in the Transport current or backfill timetable to be enriched. The initial pilot is departure boards only, not journey planning or radar. Live match rate, cancellation and backfill need verification before public activation. No API key in GitHub Pages. No change to TPF collector. The public URL is not a secret.

### National rollout — phase 1
Server accepts Swiss 7-digit station IDs and explicit stop-place SLOIDs. No hand-maintained station allowlist. Equivalent identifiers share cache entries. Cache capped at 256 stops; up to 12 concurrent distinct lookups; rolling global quota unchanged. The origin check is not authentication; guessed IDs can consume quota, so monitor abuse and limit further if needed. Frontend remains on the three-stop pilot until the deployed national smoke test is checked. Station discovery still relies on Transport API; nonstandard IDs and unmatched trips may need separate handling. Rerun national smoke after Cloudflare deploy is Ready.

### National rollout — phase 2
Frontend enabled for all supported Swiss stop identifiers after the successful seven-stop live smoke test (run 46706099569, attempt 2). No manual station list. Quota, cache and concurrency controls unchanged. Departure overlay remains dependent on Transport API and unambiguous matching. Monitor quota and matching, especially busy interchange stops.

### Native board — v0.9.11
Additive response fields: native:true, mode, railSubmode, operator, operatorRef, lineRef, noBoarding. Prefer full context stop names when available. Requests 80 results per call (upstream may return fewer). Native board can show departures without legacy course matching; current/previous legacy data are best-effort metadata and fallback. Verify deployed native smoke test after Cloudflare Ready. No new secret required.

### v0.9.12
GET /locations?q=... and /journeys?from=...&to=...&when=now|departure|arrival&mode=all|bus|train|tram[&at=UTC timestamp]. Strict input validation, one quota reservation per lookup, shared concurrency and bounded cache. No secrets in response. OJP TripRequest and LocationInformationRequest per official cookbook. Search cached 5 min, trip requests 30 s. Frontend falls back to legacy if unsupported or failed.

### Budget de requêtes et limites
Le plafond interne est de 40 appels sur une minute glissante et 18 000 appels sur 24 h glissantes, partagés par tous les services et utilisateurs. Un tableau actif à 30 s sans cache partagé représente au maximum 5 760 appels/24 h (2 par actualisation), donc quatre arrêts distincts ouverts en continu pourraient atteindre le plafond. Un même arrêt est mutualisé 30 s ; recherche d’arrêt 5 min ; itinéraire 30 s. En cas de quota atteint, HTTP 429 déclenche le secours Transport API. Le radar ne consomme pas ce quota. L'origine CORS n'est pas une authentification. Les tests vérifient le garde-fou, pas la charge en production. Les plafonds ne sont pas augmentés.

### v1.0.0
Configuration et limites identiques à la version de stabilisation 0.9.12. Aucun nouveau service, secret ou quota. Le radar conserve Transport API. Voir les [notes de version](../RELEASE-v1.0.0.md).
