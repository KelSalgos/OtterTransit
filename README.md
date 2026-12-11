# OtterTransit v1.0.2 🦦
Application web en français pour les départs et itinéraires des transports publics suisses. Bus par défaut. Aucun compte ni clé API à fournir par l’utilisateur.

**[Ouvrir OtterTransit](https://kelsalgos.github.io/OtterTransit/)** · [Notes de version 1.0.2](RELEASE-v1.0.2.md)

OJP 2.0 est la source principale des départs, de la recherche d’arrêts et des itinéraires, via le proxy Cloudflare. Transport API reste disponible en secours et pour le radar. Les favoris sont conservés localement.

## Démarrer (Windows)
Extraire le ZIP, ouvrir un terminal dans le dossier `ottertransit`, puis :

```powershell
py -m http.server 8080 --bind 127.0.0.1
```
Ouvrir http://localhost:8080 dans le navigateur. Python 3 est nécessaire pour cette commande uniquement. Alternative : tout serveur web statique. Ne pas ouvrir index.html directement (modules JavaScript et PWA nécessitent HTTP).

## Téléphone / hébergement
Publier les fichiers sur un hébergement statique HTTPS (GitHub Pages, Cloudflare Pages, etc.). Sur Android, ouvrir l'URL dans Chrome, puis menu > Ajouter à l'écran d'accueil / Installer l'application si proposé. Le service worker met en cache l'interface, jamais les départs. Les données en direct nécessitent Internet. Le site est publié sur GitHub Pages.

## Fonctionnement
- Recherche explicite d'arrêt, favoris par trajet et dernier trajet conservés localement (pas de serveur de stockage).
- Bus, trains, trams ou tous; sélection tactile de plusieurs lignes avec une destination indépendante (ou toutes) par ligne, parmi les départs reçus (jusqu’à 80 demandés par requête OJP, 40 via Transport API). Le tableau combine les lignes et trie par horaire de départ effectif. Le bouton Toutes retire les filtres de ligne ; une destination commune peut alors être choisie. Les sélections enregistrées restent disponibles si aucun départ ne correspond momentanément. Les anciens favoris d’arrêt et les trajets v0.2 sont migrés automatiquement. Nomme chaque trajet librement (Matin, Soir, Gottéron) ; plusieurs favoris sont possibles pour le même arrêt. Les deux sens se configurent séparément, sans calcul automatique du trajet inverse.
- Horaire Europe/Zurich, compte à rebours, quai si communiqué, retard et suppression si fournis.
- Actualisation du tableau toutes les 30 secondes, alignée sur :00 et :30 lorsque le tableau est visible ; arrêt des demandes périodiques en arrière-plan. Le décompte est recalculé chaque seconde. Les départs restent affichés pendant leur minute estimée tant qu’ils figurent dans les dernières données reçues ; un retard révisé peut les faire réapparaître. Une erreur conserve les dernières données en les signalant comme potentiellement périmées.
- Un horaire théorique n'est pas présenté comme une confirmation temps réel. L'API peut être incomplète, notamment pour les quais, les suppressions et les données TPF.
- Les recherches sont transmises au proxy OJP et/ou à transport.opendata.ch selon disponibilité ; aucune localisation GPS n’est demandée.

## API
- Source principale : [OpenTransportData.swiss](https://opentransportdata.swiss/), OJP 2.0 via le [proxy](proxy/README.md).
- Secours et radar : [Transport API](https://transport.opendata.ch/docs.html).
- Info trafic : annonces TPF, collecte expérimentale.

L’interface peut être hébergée statiquement sans clé côté navigateur ; un déploiement indépendant du proxy OJP nécessite une clé serveur. Les anciennes notes ci-dessous décrivent les versions historiques, pas la configuration actuelle.

## Tests
`node core.test.mjs` (Node.js facultatif). Tests unitaires sur timestamps, retard, quai modifié, suppression, filtre, compte à rebours. Tests unitaires supplémentaires : sélection multiple, destinations par ligne, tri, migration et clés de favoris. Le test navigateur a été bloqué par la politique réseau de l’environnement ; aucun test sur données TPF réelles pour cette version.

## Suite possible
Temps de marche configurable, mode maison/boulot, intégration OtterHub. Historique des retards seulement avec collecte serveur et respect des limites de l'API.

## Historique des versions
Les sections suivantes décrivent les fonctionnalités au moment de leur introduction ; certaines ont évolué depuis.

## v0.4 — Itinéraires
- Onglet indépendant : recherche de deux arrêts identifiés, inversion, départ immédiat ou date/heure de départ/arrivée (heure suisse), filtre transport, marge minimale de correspondance. Six connexions demandées (l’API peut en retourner davantage).
- Détail des étapes, marche, arrêts intermédiaires si fournis, heures estimées, retards, quais et suppressions si disponibles. Les marges calculées sont indicatives et ne garantissent pas la correspondance.
- Favoris d’itinéraires enregistrés localement, sans date/heure (ouvrent un départ immédiat). Favoris de départs existants conservés.
- Actualisation automatique des itinéraires toutes les 45 secondes lorsqu’ils sont visibles; les résultats d’une recherche immédiate peuvent évoluer.
- Tests : `node core.test.mjs` et `node journey.test.mjs`. Aucun déploiement automatique depuis cette archive.


## v0.5 — Radar et horizon de départs
- Seuls les départs effectifs entre maintenant et +35 minutes inclus sont affichés. Le filtrage se recalcule chaque seconde; les courses passées disparaissent. Les options de ligne/direction continuent d'utiliser les 40 départs obtenus de l'API, même au-delà de 35 min. Les itinéraires ne sont pas limités à 35 min.
- Nouvel onglet Radar : intégration de la carte externe https://transport.opendata.ch/examples/map.html dans une iframe, chargée uniquement quand l'onglet est ouvert, retirée en quittant l'onglet ou lorsque la page est masquée. Le lien externe reste disponible si le fournisseur bloque l'intégration. Ce n'est pas une carte native OtterTransit, elle a ses propres contrôles et ne reprend pas automatiquement les favoris ni les filtres locaux. Les positions sont estimées, pas des coordonnées GPS de véhicules. Aucun accès à la localisation de l'utilisateur demandé par OtterTransit.
- Carte externe : fonctionnement réel et permission d'intégration non vérifiés depuis cet environnement sans accès réseau. Tests unitaires de l'horizon et syntaxe JS vérifiés localement. Aucun déploiement.

## v0.6 — Radar natif
Carte Leaflet sans iframe, tuiles swisstopo, arrêts et véhicules estimés via /v2/map/stations, /vehicles et /trip. Filtres par type et nom/numéro de ligne (plusieurs séparés par virgules), recherche et centrage sur l'arrêt du tableau, détails des arrêts et courses, plein écran selon navigateur. Le radar interroge les véhicules toutes les 15 s et interpole toutes les secondes, uniquement en vue active; les positions ne sont pas du GPS. Les destinations du tableau ne sont pas automatiquement appliquées au radar (le segment fournit le prochain arrêt, pas le terminus). Les bus peuvent être représentés en ligne droite. En cas d'échec les positions sont masquées, la carte originale reste accessible. Les favoris restent locaux et les départs limités à 35 min. Tests purs : node radar.test.mjs. Les appels réseau et le rendu réel sont à vérifier sur GitHub Pages; Leaflet et les tuiles nécessitent Internet. Voir THIRD_PARTY_NOTICES.md.

## v0.7 — Lignes autorisées dans les itinéraires
La recherche demande jusqu'à 16 itinéraires à l'API. Les lignes détectées dans les résultats sont proposées sous forme de boutons multisélection. Toutes désactive le filtre. Une sélection impose que chaque trajet motorisé utilise une ligne choisie (catégorie + numéro, comme B 2) ; la marche reste autorisée. Ce filtre local ne force pas le calculateur distant à inventer des alternatives et ne couvre que les itinéraires reçus. Les lignes choisies restent disponibles pendant l'actualisation, même si elles disparaissent des résultats. Les favoris mémorisent leur propre liste de lignes, y compris après rechargement, et les anciens favoris restent compatibles (toutes les lignes). Les variantes de lignes peuvent être enregistrées séparément pour le même trajet. Pas de modification du radar ni du tableau des départs. Tests : node journey.test.mjs.

## v0.8 — OtterAlert (expérimental)
Trafic TPF : GitHub Actions collecte la section des perturbations en cours de la page officielle toutes les dix minutes, au mieux, puis publie un JSON factuel dans la branche isolée traffic-data. Le site existant reste sur GitHub Pages, sans changement de mode de déploiement, sans clé API ni nouveau serveur. Le navigateur lit le JSON public via raw.githubusercontent.com toutes les deux minutes (cache et planification non garantis). En cas d'échec ou d'état inconnu, aucun trajet n'est marqué touché; les associations sont désactivées au-delà de 30 minutes. Le rapprochement utilise l'opérateur TPF, la ligne explicitement citée, et un intervalle proche de maintenant (35 minutes) faute de période structurée. Il indique une perturbation potentielle et n'infère ni suppression, ni direction, ni arrêt non desservi. Les travaux futurs ne sont pas couverts et restent accessibles sur le lien TPF. Les favoris et horaires restent inchangés. Le collecteur HTML est expérimental, dépend de la structure et disponibilité du site, et doit être vérifié sur les vrais résultats et selon les conditions de réutilisation du fournisseur. Seuls des identifiants factuels et une catégorie générique sont republiés, pas les textes ou images des annonces. Tests locaux de logique : node alerts.test.mjs. Le workflow peut nécessiter une autorisation Actions (contents: write).

## v0.8.1 — Périodes des perturbations
Extraction expérimentale de périodes horaires le jour suisse de collecte (14h00 à 19h00, 14:00 – 19:00) et fins seules (jusqu’à 19:00 environ). Séparation des annonces par dernière mise à jour lorsque disponible. Une période complète limite les associations à son intervalle, fin exclue; une fin seule limite les associations aux trajets proches/à venir avant cette fin. En l'absence de période interprétable, le comportement prudent de v0.8 reste en place. Dates sur plusieurs jours, horaires nocturnes ambigus et travaux futurs ne sont pas déduits. La première collecte v0.8 a réussi sur le site réel en état sans perturbation; l'extraction de périodes actives reste à valider sur des annonces réelles. Tests sur exemples synthétiques et formulations observées.

## v0.9 — OtterAlert 48H
Collecte prévue toutes les 15 minutes via GitHub Actions (sans garantie de ponctualité). Les annonces structurées Du/Au sont extraites, dédoublonnées et affichées si elles chevauchent les 48 prochaines heures. Les plages nocturnes quotidiennes explicites sont calculées séparément; les restrictions complexes non interprétables restent informatives sans association aux trajets. Un rendu Chromium de secours tente de lire les fiches si le HTML brut ne les expose pas. Si indisponibles, l'interface indique que la collecte planifiée n'est pas confirmée. Aucun serveur ni modification de l'hébergement. Le rapprochement reste indicatif, par transporteur, ligne et intervalle. Le rendu du site réel et la couverture exhaustive des fiches restent à vérifier.

## v0.9.1 — Correction du collecteur
Le runner est fixé à Ubuntu 24.04 pour Playwright. Le navigateur tente les filtres de lignes publics et fusionne les fiches extraites; une couverture partielle est signalée. Test de régression sur les deux travaux de longue durée de la ligne 336 signalés par un utilisateur. Les interactions sur le site réel restent à valider. La programmation aux quarts d'heure est conservée.

## v0.9.2 — Motif concret des perturbations
Le collecteur extrait le titre factuel court placé entre le statut et le texte de période, et reformule notamment les déplacements d'arrêts, arrêts non desservis et déviations. Le champ facultatif summary est affiché dans Trafic et sous les départs/étapes concernés (deux résumés maximum en ligne, avec dates). Les anciens JSON et les titres non reconnus gardent un motif générique. La déduplication distingue les résumés différents pour une même période et ligne. Pas d'inférence sur l'arrêt effectivement emprunté; pas de reproduction des communiqués complets. Collecte aux quarts d'heure inchangée.

## Maintenance du collecteur TPF
Les déclenchements GitHub Actions sont décalés aux minutes 07, 22, 37 et 52 pour réduire les risques de saturation des créneaux habituels. La fréquence cible reste de 15 minutes, sans garantie de ponctualité. Les données de plus de 30 minutes restent considérées comme anciennes. Un lancement manuel du workflow est possible depuis Actions si nécessaire.

## v0.9.3 — Tableau et directions
Le tableau des départs s’actualise toutes les 30 secondes (itinéraires : 45 s ; radar : 15 s ; lecture des alertes : 2 min). Les départs sont filtrés par minute estimée, avec un horizon de 35 minutes. Les alertes dont une direction unique est identifiable sont rapprochées de la destination du véhicule ; les alertes sans direction claire restent associées à la ligne. Les dates des perturbations incluent l’année. Le rapprochement textuel reste indicatif. Le collecteur conserve son cron de secours aux minutes 07, 22, 37 et 52 et accepte les déclenchements workflow_dispatch externes.

## v0.9.4 — Ordre des favoris
Les favoris de départs et d’itinéraires se réorganisent par glisser-déposer via leur poignée, à la souris ou au doigt. Les flèches du clavier et les touches Début/Fin déplacent également le favori sélectionné. L’ordre est enregistré immédiatement dans le stockage local existant ; aucune migration nécessaire. Modifier un favori conserve sa position. Tests : `node favorite-sort.test.mjs`.

### Correctif du collecteur — pictogrammes de lignes
Les annonces en cours peuvent identifier les lignes uniquement par des images. Le collecteur HTML lit leurs identifiants dans les chemins TPF `/Images/Lines/` ; le parseur les utilise dans les annonces datées lorsque les lignes ne sont pas précisées dans le texte. Les titres ferroviaires explicites peuvent être résumés même sans libellé « En cours ». Test de régression S20/S21 (Sugiez – Neuchâtel, 1er décembre 2026). La cadence et les workflows restent inchangés.

### Extension aux travaux et manifestations
Les deux collecteurs (HTML et navigateur) transmettent les identifiants des pictogrammes. Le parseur peut les utiliser aussi dans les fiches planifiées délimitées par Du/Au ; les mentions textuelles explicites restent prioritaires et les mentions contradictoires ne sont pas résolues par les images. Les pictogrammes placés avant la première fiche ne sont pas associés. Les périodes et l’horizon de 48 h restent inchangés. La disposition exacte des badges dans les fiches réelles reste à vérifier.

### Correctif funiculaire F / 2030
Le pictogramme F est reconnu et normalisé vers 2030. Les mentions explicites de lignes concernées sont prioritaires sur les autres mentions de lignes, notamment les alternatives proposées aux voyageurs. Les interruptions du service de funiculaires sont résumées et les deux identifiants F/2030 correspondent à la même ligne. Tests sur l’annonce du 27 août au 5 décembre 2026.

## v0.9.5 — Bandeau Trafic détaillé
Le bandeau cliquable indique les lignes concernées par les perturbations en cours, triées et dédoublonnées, ainsi que le nombre d’annonces planifiées sur 48 h. Les lignes non identifiées, la collecte partielle et les données anciennes sont signalées explicitement. Le funiculaire est affiché F. Aucun changement des fréquences de collecte. Tests : `node alerts.test.mjs`.

## v0.9.6 — Couleurs du bandeau Trafic
Vert et symbole ✓ quand la dernière collecte confirme l’absence de perturbation en cours ; orange et symbole ⚠ quand une perturbation est annoncée ; gris neutre si les données sont anciennes ou l’état non confirmé. Les annonces planifiées seules ne déclenchent plus le fond orange. Les informations textuelles et le lien vers Trafic restent accessibles.

## v0.9.7 — Causes et restrictions de service
Extraction des causes courtes, des restrictions sur une ligne et des consignes factuelles reconnues (arrêt provisoire, trajet impossible, horaire modifié). Les détails participent au dédoublonnage des annonces planifiées. Les autres consignes restent à consulter sur le site officiel. Régression ligne 496, Fiaugères, texte multiligne et aplati.

## v0.9.8 — Recherche arrière des départs retardés
Le tableau interroge en parallèle les 40 prochains départs et les 40 départs à partir de maintenant moins 30 minutes, via `datetime` en heure suisse. Seuls les anciens départs avec une prévision positive encore valable sont récupérés. Fusion des deux réponses, sans conserver les anciennes prévisions entre actualisations. Si la requête arrière échoue, le tableau principal reste disponible et indique la limitation. Horizon d’affichage 35 min et cadence 30 s inchangés. La couverture dépend de la limite de résultats et des prévisions disponibles chez le fournisseur. Tests : `node core.test.mjs`.

### OJP pilot (not enabled)
Maintenance notice and optional OJP departure overlay. See [proxy setup](proxy/README.md). Existing version remains 0.9.8 while testing; OJP_PROXY_URL is empty by default.

### v0.9.9 — live OJP pilot
Enabled for the three tested station IDs only. Other stops use the existing provider without contacting the proxy. The overlay uses a bounded 10-second request and falls back to Transport API if the proxy fails. Rollback: set OJP_PROXY_URL to an empty string and bump the service worker cache. Journey planning, radar and TPF collector are unchanged. This is an opt-in station pilot, not nationwide OJP coverage.

### v0.9.10 — OJP Suisse
The frontend now requests OJP for all compatible Swiss station identifiers (7-digit Swiss DiDok IDs and explicit stop-place SLOIDs), with no three-stop allowlist. Existing timetable, favorites, 30-second refresh, 35-minute horizon and 30-minute lookback remain unchanged. Unmatched departures or proxy failures retain Transport API data. The national proxy smoke test passed on 2026-12-01 for seven representative stops; Lausanne still needs improved matching. Nationwide eligibility is not a guarantee of prediction coverage at every stop. Journey, radar and the TPF collector are unchanged. Rollback: empty OJP_PROXY_URL and bump the service-worker cache.

### v0.9.11 — OJP principal
OJP StopEvent rows are now the primary departure timetable and can appear without an exact Transport API match. The proxy exports mode and destination metadata and requests 80 results per call. Legacy data preserves labels when a route matches unambiguously, supplies missing forecasts for exact matches, and supplements the uncovered later tail. Legacy remains the fallback if native data is unavailable or no compatible mode is returned. Station search, journey planner and radar still use Transport API. New worker advertises `native:true`; old proxy automatically keeps the hybrid mode until Cloudflare deploys. Favorites are not rewritten; labels can differ where no trustworthy legacy metadata is available, especially during Transport API outages. No change to key, quotas or TPF collector.

### v0.9.12 — OJP itinéraires
Stop search uses OJP LocationInformationRequest first; journeys use TripRequest first with intermediate stops and explanatory realtime. Fallback to Transport API on request/format failure. Existing filters and favorites remain local; line and scheduled transfer margin filters apply only to returned alternatives, not exhaustive constrained routing. Swiss civil time conversion rejects nonexistent spring-forward times; ambiguous autumn times use the earlier occurrence. Search results retain traditional Swiss IDs when convertible. Radar unchanged. Shared quota remains unchanged; location cache 5 minutes and journey cache 30 seconds. Live smoke test required after Worker deployment.

### Préparation 1.0.0 — contrôles de stabilité
Tests de panne des fournisseurs (HTTP 503, réponse invalide, annulation), favoris et filtres, intégrité du shell PWA, quota partagé et regroupement de requêtes. Radar inchangé : Transport API, positions estimées, pas GPS. Les favoris locaux ne sont ni synchronisés ni réécrits. En cas de panne Transport API, certains libellés OJP peuvent différer et nécessiter de choisir à nouveau la destination. Les filtres d’itinéraires s’appliquent aux alternatives reçues. Pour activer une mise à jour PWA, fermer toutes les fenêtres/onglets OtterTransit puis rouvrir ; les données en direct nécessitent internet. Le cache actuel est un secours pour les fichiers d’interface, pas une copie hors ligne des horaires.

### v1.0.0 — première version stable (1er décembre 2026)
Bandeau de maintenance retiré, cache PWA renouvelé et release GitHub. Départs, recherche d’arrêts et itinéraires OJP avec secours Transport API, radar existant et info trafic TPF expérimentale. Tests automatisés de régression, panne, quota, cache et fichiers PWA validés avant publication. Les tests en direct ont porté sur des arrêts et trajets représentatifs ; disponibilité des prévisions, exhaustivité des résultats et compatibilité de certains libellés dépendent des fournisseurs. Pas de changement de clé, de quota ou de collecteur TPF. Consulter les [notes de version](RELEASE-v1.0.0.md).

### v1.0.1 — Tableau compact (2 décembre 2026)
Recherche, favoris et filtres du tableau des départs repliables séparément, avec état mémorisé localement. Recherche ouverte au premier lancement, sinon volets repliés par défaut ; résumé des lignes actives et du favori. Les filtres, favoris et actualisations restent inchangés. Aucun changement des sources, du proxy ou des quotas.

### v1.0.2 — Informations trafic enrichies (11 décembre 2026)
Reconnaissance des restrictions d’accès aux gares, des restrictions géographiques de circulation et des suppressions de services nommés. Extraction de consignes supplémentaires et de retards annoncés. Quinze groupes de tests de logique passent ; les nouveaux exemples français sont reconstitués, et la collecte réelle reste à valider. Aucun changement des sources de départs, du proxy OJP, des favoris ou des fréquences de collecte. Voir [les notes de version](RELEASE-v1.0.2.md).
