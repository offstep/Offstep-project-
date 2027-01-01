# Tasks — Solde des produits impayés

## Phase 0 — Spécification
- [x] Définir le solde comme valeur des produits fournis et non réglés à OFFSTEP.
- [x] Séparer le solde produit des reversements livreurs.
- [x] Interdire les montants simulés et les constantes.
- [ ] Confirmer la prise en charge éventuelle des paiements partiels.

## Phase 1 — Audit
- [x] Repérer le KPI « Reversements » actuel alimenté par `courier_collections`.
- [x] Vérifier les tables financières et commandes existantes.
- [x] Confirmer que la base consultée contient actuellement zéro commande et zéro ligne de commande.
- [ ] Identifier l'écran exact où le chiffre 22 000 F apparaît et vérifier le bundle/cache servi.

## Phase 2 — Implémentation
- [ ] Implémenter le calcul des produits impayés depuis les commandes et paiements confirmés.
- [ ] Exclure commandes annulées/refusées et abonnements.
- [ ] Ajouter un détail des commandes composant le solde.
- [ ] Corriger les libellés et liens du tableau de bord sans casser les reversements livreurs.

## Phase 3 — Validation
- [ ] Tests de calcul et de non-régression.
- [ ] Vérifier les permissions Supabase.
- [ ] Vérifier les états chargement, erreur et vide.
- [ ] Contrôler l'interface en ligne et après actualisation du service worker.
- [ ] Revue finale avant fusion/déploiement.
