# Plan — Solde des produits impayés

## Architecture conservée
- Frontend JavaScript vanilla existant.
- Supabase comme source de vérité.
- Calcul et autorisation côté serveur lorsque les données financières sont exposées à un revendeur.
- Tableau d'administration réservé aux rôles autorisés.

## Étapes
1. Cartographier les états réels de commande/paiement et la règle de règlement complet.
2. Ajouter un calcul fiable du montant dû à partir des commandes actives et des paiements validés, sans utiliser `courier_collections`.
3. Ajouter un relevé par commande pour expliquer le total.
4. Renommer la tuile du tableau de bord en « Produits impayés » et la relier au relevé.
5. Conserver séparément « Reversements livreurs ».
6. Ajouter tests unitaires pour l'agrégation et tests d'intégration/RLS pour l'accès admin.
7. Vérifier le comportement réseau/cache et le rendu mobile.

## Sécurité et intégrité
- Aucun changement des commandes, paiements ou soldes existants lors du calcul.
- Aucun montant fixe ou valeur de secours financière.
- Les erreurs de lecture ne doivent pas être présentées comme un solde nul : afficher un état d'erreur/rechargement.
- Pas de migration de production ni de déploiement automatique avant vérification.
