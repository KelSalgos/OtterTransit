# OtterTransit v1.0.2 — Informations trafic enrichies

11 décembre 2026

## Correctifs
- Reconnaissance des restrictions d’accès aux gares et quais.
- Reconnaissance des restrictions de circulation par secteur et des suppressions de services nommés.
- Extraction de causes d’exploitation, de consignes de signalisation et d’accessibilité, de retards annoncés et de conseils de transport alternatif.
- Numéro de version et cache PWA mis à jour.

## Validation et limites
Les quinze groupes de tests de logique du module trafic ont réussi dans l’environnement de test JavaScript. Les trois nouveaux cas sont des formulations françaises reconstituées ; leur reconnaissance dans le flux réel reste à confirmer. Les alertes restent indicatives et le site officiel fait foi. Aucune modification des fréquences d’actualisation, des sources de départs, du proxy OJP, des favoris, du radar ou du planificateur d’itinéraires.
