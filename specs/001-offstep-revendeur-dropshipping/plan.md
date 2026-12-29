# Plan d'implémentation — OFFSTEP

## Architecture existante à préserver
- Frontend JavaScript vanilla en modules ES.
- Supabase comme backend et base de données.
- Styles existants dans `style.css` et `availability.css`.
- Catalogue actuel, photos, couleurs, authentification client, panier, checkout et interface admin.
- Palette existante OFFSTEP (base neutre/noir, accent bleu déjà présent).

## Orientation UX
- Positionnement explicite : « Espace revendeurs » / « Catalogue professionnel ».
- Header simplifié avec identité OFFSTEP, recherche, compte et panier/commandes.
- Accueil catalogue éditorial, cartes produit orientées photo, prix et couleurs.
- Fiche produit avec galerie, sélecteur de couleur, saisie pointure souhaitée et quantité.
- Aucun affichage de stock, état de disponibilité, tailles existantes en inventaire ou filtre « disponible uniquement ».
- Panier et checkout orientés commande revendeur et destinataire final.

## Étapes techniques
1. Retirer les concepts de disponibilité du frontend revendeur et supprimer toute dépendance d'affichage aux quantités réelles.
2. Remplacer les filtres de stock et de tailles issues de l'inventaire par des filtres catalogue et une plage de saisie commerciale.
3. Revoir les cartes et fiches produits sans casser la galerie ni les variantes de couleur.
4. Réorganiser le panier et le checkout selon le rôle du revendeur et le mode logistique.
5. Définir les contrats backend sans exposer les détails internes; implémenter dans une étape séparée après audit des fonctions SQL existantes.
6. Ajouter tests unitaires et parcours UI avec données fictives isolées.

## Contraintes
- Ne pas faire de refonte globale de la stack.
- Ne pas migrer ou modifier la base de production dans cette étape.
- Ne pas créer de vrais paiements/commandes.
- Ne pas publier en production sans accord explicite.
- Toute règle de substitution non confirmée doit rester configurable et désactivée par défaut.
