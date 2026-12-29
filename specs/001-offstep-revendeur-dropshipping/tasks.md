# Tâches — OFFSTEP

## Phase 0 — Spécification
- [x] Définir la vision produit B2B dropshipping.
- [x] Définir les rôles revendeur / administrateur.
- [x] Définir les trois modes de remise/livraison.
- [x] Définir les scénarios d'encaissement et de règlement.
- [x] Définir les critères de non-divulgation du stock.
- [ ] Faire valider la spécification fonctionnelle complète.

## Phase 1 — Audit ciblé de l'existant
- [x] Vérifier les routes catalogue, produit, panier, checkout et compte.
- [x] Cartographier les données réellement renvoyées par les RPC catalogue et commande.
- [x] Repérer les composants UI qui révèlent stock, pointures ou quantités.
- [ ] Vérifier les tests et workflows disponibles.

## Phase 2 — Frontend catalogue
- [x] Refaire l'accueil en vitrine professionnelle revendeur.
- [x] Refaire les cartes produit : photo, nom, prix, couleurs.
- [x] Refaire la fiche produit : galerie, couleur, pointure souhaitée, quantité.
- [x] Retirer filtres, compteurs et libellés de disponibilité.
- [x] Le contrat RPC ne renvoie plus tailles, variantes, quantités ni état de stock ; tests automatisés ajoutés.

## Phase 3 — Panier et checkout
- [ ] Définir le flux client final et les trois modes de remise. (spécifié, implémentation à venir)
- [ ] Définir les formulaires conditionnels par mode.
- [ ] Distinguer encaissement client final, règlement OFFSTEP et reversement revendeur.
- [ ] Relier le frontend à un résultat de vérification serveur sans fuite de stock.

## Phase 4 — Validation
- [ ] Ajouter tests de non-régression.
- [ ] Tester mobile et desktop.
- [ ] Effectuer revue accessibilité et sécurité.
- [ ] Présenter la PR sans fusion ni déploiement automatique.
