# Spécification — OFFSTEP, vitrine B2B de dropshipping

**Statut :** cadrage initial  
**Branche :** `spec/001-offstep-revendeur-dropshipping`

## 1. Contexte et problème
OFFSTEP est une entreprise qui détient un stock central de chaussures et fournit des revendeurs. Les revendeurs sollicitent actuellement OFFSTEP individuellement pour savoir si une paire peut être fournie. Cette charge manuelle ralentit le traitement des demandes.

La plateforme doit permettre aux revendeurs de consulter un catalogue et de soumettre des commandes sans leur donner accès à l'inventaire interne. OFFSTEP vérifie les demandes en privé et organise l'exécution.

## 2. Objectifs
- Transformer le frontend actuel en vitrine professionnelle réservée aux revendeurs.
- Présenter les produits avec image principale, nom, prix revendeur et couleurs illustrées.
- Permettre de choisir une pointure souhaitée et une quantité sans exposer les pointures réellement en stock.
- Confier au backend la vérification du stock et l'application des règles de substitution.
- Permettre trois modes d'exécution : livraison OFFSTEP au client final, retrait par le revendeur, remise au livreur du revendeur.
- Représenter clairement les flux d'encaissement et de règlement entre client final, revendeur et OFFSTEP.

## 3. Non-objectifs de cette première refonte frontend
- Ne pas créer une marketplace multi-vendeurs.
- Ne pas exposer le stock, les tailles disponibles ou les quantités restantes.
- Ne pas permettre au modèle IA de confirmer seul une commande ou de modifier le stock.
- Ne pas inventer les frais, zones de livraison, délais, commissions ou règles de substitution.
- Ne pas supprimer ou remplacer Supabase, l'authentification, les données et les outils d'administration existants.
- Ne pas intégrer un fournisseur IA ou un prestataire de paiement sans spécification et configuration séparées.

## 4. Utilisateurs et parcours
### Revendeur
1. Se connecte à son espace.
2. Parcourt et recherche le catalogue OFFSTEP.
3. Ouvre une fiche produit, consulte la galerie, les couleurs et le prix.
4. Saisit la pointure demandée et la quantité.
5. Ajoute au panier ou soumet une demande de commande.
6. Reçoit une décision du backend : demande confirmée, alternative à accepter, ou demande impossible. Le message ne révèle jamais les détails du stock.
7. Choisit le mode d'exécution et renseigne les coordonnées utiles du client final ou du transporteur.
8. Suit le statut et les obligations financières de la commande.

### Administrateur OFFSTEP
- Gère les produits, photos, couleurs, prix, stock privé et règles de substitution.
- Consulte les commandes, les décisions de vérification, les modes logistiques et les mouvements financiers.
- Peut corriger/valider manuellement les cas exceptionnels avec une trace d'audit.

## 5. Exigences fonctionnelles
### Catalogue
- **FR-001** : afficher une image principale, le nom du modèle, le prix revendeur et les couleurs illustrées.
- **FR-002** : permettre recherche et filtres sur les attributs publiés (marque, catégorie, modèle), sans filtre de disponibilité ni filtre de tailles en stock.
- **FR-003** : une fiche produit affiche une galerie, les couleurs et un champ/sélecteur de pointure souhaitée. La liste de tailles proposées est une plage commerciale configurable, jamais dérivée du stock.
- **FR-004** : masquer les quantités, les états disponible/épuisé, les tailles en stock, les alertes de faible stock et toute donnée qui permettrait de les déduire.

### Demande et commande
- **FR-005** : le revendeur saisit pointure souhaitée et quantité; le navigateur ne décide pas de la faisabilité.
- **FR-006** : le backend consulte le stock privé et les règles de substitution configurées par OFFSTEP.
- **FR-007** : une demande ne passe à confirmée qu'après validation serveur et réservation atomique du stock.
- **FR-008** : si une substitution change la pointure/couleur ou autre caractéristique demandée, elle est présentée au revendeur pour acceptation avant confirmation définitive.
- **FR-009** : les messages renvoyés au revendeur communiquent le résultat et les prochaines étapes, sans révéler la structure de l'inventaire.

### Livraison et retrait
- **FR-010** : proposer livraison par OFFSTEP au client final, retrait par le revendeur, ou remise au transporteur du revendeur.
- **FR-011** : pour livraison OFFSTEP, recueillir les coordonnées du destinataire final et les instructions nécessaires.
- **FR-012** : pour transporteur du revendeur, recueillir l'identité et les coordonnées de retrait nécessaires et contrôler la remise.
- **FR-013** : pour retrait par le revendeur, prévoir un processus de remise et un statut de collecte.

### Encaissement et règlement
- **FR-014** : enregistrer séparément le mode d'encaissement du client final et le mode de règlement dû à OFFSTEP.
- **FR-015** : prendre en charge le scénario paiement à la livraison encaissé par le livreur OFFSTEP, puis reversement du montant dû au revendeur selon un relevé de commande.
- **FR-016** : prendre en charge le scénario où le revendeur a déjà encaissé le client final et doit régler OFFSTEP, alors qu'OFFSTEP effectue la livraison.
- **FR-017** : ne pas supposer que le livreur encaisse toujours; le choix dépend de l'accord et des instructions de la commande.
- **FR-018** : distinguer prix produit, frais de livraison, montant encaissé, montant dû à OFFSTEP et montant à reverser au revendeur.

## 6. Exigences non fonctionnelles
- **NFR-001** : expérience mobile-first, rapide et utilisable sur petits écrans.
- **NFR-002** : conserver la palette et les composants visuels OFFSTEP existants comme base, avec une hiérarchie visuelle cohérente.
- **NFR-003** : aucun stock ou prix autoritatif calculé côté client.
- **NFR-004** : toutes les données sensibles sont protégées par les permissions et politiques Supabase.
- **NFR-005** : les écrans ont des états chargement, erreur, vide, succès et attente de validation.
- **NFR-006** : aucune information de disponibilité ne doit apparaître dans les libellés, badges, filtres, métadonnées ou réponses d'erreur côté revendeur.

## 7. Critères d'acceptation frontend
- **AC-001** : le catalogue ne contient aucune mention de « stock en direct », « pointures disponibles », « épuisé », « stock limité » ou équivalent.
- **AC-002** : les cartes produit affichent photo principale, nom, prix et aperçu des couleurs.
- **AC-003** : les tailles présentées proviennent d'une plage de saisie/configuration commerciale, jamais des variantes en stock.
- **AC-004** : le revendeur peut saisir une pointure souhaitée et une quantité sans obtenir de retour sur les tailles détenues.
- **AC-005** : les retours de vérification sont neutres et ne révèlent pas les quantités ou tailles internes.
- **AC-006** : les trois modes logistiques sont proposés avec des formulaires adaptés.
- **AC-007** : les scénarios financiers restent distincts et visibles dans le récapitulatif de commande.
- **AC-008** : le frontend conserve les données et les fonctions existantes non incompatibles avec le nouveau modèle.
- **AC-009** : les tests vérifient l'absence de fuite de données d'inventaire dans le DOM et les réponses publiques.

## 8. Hypothèses à confirmer avant le checkout final
- La plage commerciale des pointures (proposition initiale 36–46) reste configurable.
- Les règles exactes de substitution sont définies par OFFSTEP et peuvent varier par modèle/catégorie.
- Le tarif de livraison, les zones, le délai et les modalités de reversement ne sont pas encore définis.
- Les commandes doivent être rattachées à un revendeur identifié; le mode d'inscription/validation du compte reste à vérifier dans l'existant.

## 9. Découpage de livraison
1. Spécification et audit de l'existant.
2. Refonte du frontend catalogue et fiches produit sans données de stock visibles.
3. Refonte du parcours panier/checkout pour demandes revendeur et trois modes logistiques.
4. Contrats backend pour disponibilité privée, substitution, réservation et flux financiers.
5. Interface d'administration des règles, commandes, stock et règlements.
6. Tests de bout en bout, revue sécurité et déploiement après validation.
