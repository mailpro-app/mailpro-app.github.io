# Instant Mail

Adresses e-mail temporaires gratuites, en français, sans inscription.

## Fonctionnement

- L'interface génère une adresse jetable via l'API publique mail.tm.
- Les adresses et les jetons sont conservés uniquement dans le navigateur (localStorage).
- La boîte se rafraîchit toutes les 8 secondes, les messages s'ouvrent en lecture isolée.

## Hébergement

Site statique : GitHub Pages, Cloudflare Pages ou tout hébergeur statique.

## Limites

- Domaine fourni par mail.tm (`@euploading.com`).
- Le fournisseur peut limiter les appels depuis un autre domaine (CORS) : dans ce cas, un petit relais est nécessaire.
