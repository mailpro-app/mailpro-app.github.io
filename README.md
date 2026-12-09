# Instant Mail

Adresses e-mail temporaires gratuites, en français, sans inscription.

- Site : https://mailpro-app.github.io/

## Fonctionnement

- L'interface génère une adresse jetable via l'API publique de Guerrilla Mail (appelable depuis le navigateur).
- Les adresses et les jetons de session sont conservés uniquement dans le navigateur (localStorage).
- La boîte se rafraîchit toutes les 7 secondes ; les messages s'ouvrent en lecture isolée.

## Hébergement

Site statique : GitHub Pages (branche main, racine).

## Limites

- Domaine fourni par Guerrilla Mail (les adresses finissent par @guerrillamailblock.com).
- Une adresse expire au bout d'une heure environ.
- Les messages restent chez le fournisseur : ne rien y recevoir de sensible.
