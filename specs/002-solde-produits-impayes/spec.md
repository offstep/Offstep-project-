# Spec 002 — Solde des produits impayés revendeur

**Statut :** cadrage validé techniquement, implémentation à vérifier  
**Branche :** `fix/reseller-unpaid-products-balance`

## Objectif
Le compteur financier OFFSTEP doit représenter uniquement la valeur des chaussures et produits fournis à un revendeur et qui n'ont pas encore été réglés à OFFSTEP.

## Règles métier
- Une commande active non réglée contribue au solde à hauteur du montant produit restant dû.
- Lorsqu'un paiement de commande est confirmé et que la commande est intégralement réglée, sa contribution devient zéro.
- Une commande annulée ou refusée ne contribue jamais au solde.
- Un paiement d'abonnement ne contribue jamais au solde des produits.
- Les encaissements et reversements des livreurs restent un flux comptable séparé. La table `courier_collections` ne doit jamais alimenter ce compteur.
- Le montant est calculé à partir des commandes et de leur état de paiement en base, jamais depuis une constante, le cache navigateur ou un chiffre de démonstration.
- Le compteur doit être nommé explicitement « Produits impayés » ou « À régler à OFFSTEP », et non « Reversements ».

## Périmètre
- Tuile de synthèse de l'administration OFFSTEP.
- Relevé détaillé permettant d'identifier les commandes composant le solde.
- Conservation de la page « Reversements » existante pour les sommes collectées par les livreurs.

## Critères d'acceptation
- AC-001 : une commande active impayée ajoute son montant produit au compteur.
- AC-002 : après confirmation du paiement complet, cette commande ne contribue plus.
- AC-003 : une commande annulée ou refusée ne contribue pas.
- AC-004 : un abonnement et une collecte de livreur ne modifient pas ce compteur.
- AC-005 : plusieurs commandes sont agrégées sans double comptage.
- AC-006 : le total est recalculé depuis Supabase à l'ouverture/actualisation du tableau de bord.
- AC-007 : aucun solde n'est simulé ni initialisé à 22 000 F ou à une autre valeur fixe.
- AC-008 : la page Reversements conserve sa logique propre et son libellé de flux livreur.
- AC-009 : tests couvrent les cas payé, impayé, partiel si pris en charge, annulé, refusé et abonnement.

## Point de validation des données
Le schéma actuel expose `orders.total`, `orders.status`, `orders.payment_status` et `payments.kind/order_id/status/amount_expected`. Avant de choisir la formule définitive, confirmer si le système supporte des paiements partiels et quelle colonne/transition constitue la preuve de règlement complet. Ne pas déduire un paiement confirmé d'une simple capture envoyée ou d'un paiement à vérifier.
