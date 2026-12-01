# 🦦 OtterTransit 1.0.0 — première version stable

**1er décembre 2026**

[Ouvrir OtterTransit](https://kelsalgos.github.io/OtterTransit/)

## Départs
- OJP 2.0 comme source principale pour les arrêts suisses compatibles, avec Transport API en secours.
- Horizon de 35 minutes, actualisation toutes les 30 secondes lorsque le tableau est visible.
- Prévisions de retard, suppressions et quais lorsqu'ils sont communiqués ; récupération des départs retardés dans la fenêtre de recherche arrière de 30 minutes.
- Favoris locaux personnalisables, sélection de plusieurs lignes et destinations.

## Itinéraires
- Recherche d'arrêts et calcul d'itinéraires via OJP 2.0.
- Départ immédiat ou à une heure choisie, arrivée à une heure imposée.
- Correspondances, arrêts intermédiaires et prévisions disponibles.
- Filtres des lignes autorisées et de la marge minimale, appliqués aux alternatives reçues.
- Favoris d'itinéraires.

## Radar, trafic et application
- Radar Transport API conservé : positions estimées à partir des horaires, pas de GPS.
- Info trafic TPF expérimentale, dont les travaux annoncés dans les 48 prochaines heures.
- Interface française adaptée aux appareils mobiles, PWA installable, favoris enregistrés localement.
- Bandeau de maintenance retiré, cache de l'interface renouvelé.

## Stabilité et limites connues
- Tests de régression, mécanismes de secours, contrôle du quota et cache, vérification du shell PWA.
- Les prévisions dépendent des fournisseurs et ne sont pas disponibles pour toutes les courses.
- Les itinéraires filtrés ne constituent pas une recherche exhaustive de toutes les combinaisons.
- Certains libellés de favoris peuvent différer en cas de panne de Transport API ; les favoris ne sont pas synchronisés entre appareils.
- Quota interne OJP partagé : 40 requêtes/minute et 18 000/24 h glissantes. En cas d'indisponibilité, recours à Transport API.
- Les données en direct nécessitent Internet. Pour une mise à jour PWA, fermer les fenêtres et onglets de l'application puis la rouvrir si nécessaire.

Merci à toutes les personnes qui ont participé aux tests et aux retours !
