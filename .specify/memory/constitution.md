# OFFSTEP — Constitution produit

## Vision
OFFSTEP est une plateforme B2B de dropshipping et d'approvisionnement de chaussures. L'entreprise OFFSTEP détient le stock central et sert des revendeurs qui commandent pour leurs clients finaux.

## Principes non négociables
1. **Catalogue, pas boutique grand public** : l'interface principale s'adresse aux revendeurs authentifiés et présente les modèles, photos, couleurs et prix de vente revendeur.
2. **Stock strictement privé** : aucune quantité, disponibilité par pointure, seuil de stock, ou état d'inventaire n'est exposé au revendeur.
3. **Décision côté serveur** : seul le backend peut confirmer une commande, réserver du stock, appliquer les substitutions et calculer les montants.
4. **Substitution contrôlée** : les règles de pointures sont configurées par OFFSTEP. Une alternative n'est jamais choisie arbitrairement par le navigateur ou par l'IA seule. Toute substitution qui change les caractéristiques demandées est explicitée et soumise à acceptation du revendeur.
5. **Dropshipping multi-flux** : une commande peut être livrée au client final par OFFSTEP, retirée chez OFFSTEP, ou remise au transporteur du revendeur.
6. **Comptabilité explicite** : chaque commande identifie qui encaisse le client final, qui paie OFFSTEP, les frais, les sommes à reverser et le bénéficiaire. Aucun solde ou reversement ne doit être simulé.
7. **Conserver la pile** : garder JavaScript vanilla et Supabase existants, préserver les données, l'authentification, les photos, l'administration et la palette actuelle sauf décision spécifiée.
8. **Mobile-first et accessible** : parcours rapide sur téléphone, états de chargement/erreur/vide, commandes accessibles au clavier et libellés clairs.
9. **Aucune donnée inventée** : ne pas inventer tarifs, zones, délais, frais, règles de pointures, moyens de paiement ou promesses logistiques.

## Sécurité et qualité
- Aucun secret dans le frontend.
- Les permissions sont contrôlées par Supabase/RLS et fonctions serveur.
- Le prix, les frais, les totaux, le stock et les transitions de commande sont vérifiés côté serveur.
- Les tests ne créent ni commande réelle, ni paiement, ni mouvement de stock de production.
- Pas de migration ni déploiement en production sans autorisation explicite.

## Processus
Spécification avant implémentation : clarifier les parcours, écrire les critères d'acceptation, établir un plan compatible avec l'existant, puis livrer par petites étapes vérifiables. Toute capacité non encore implémentée est signalée comme telle.
