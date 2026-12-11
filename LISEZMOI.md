# BéninArtclip — guide de démarrage

Application web statique (aucun build) permettant de déposer des clips, de suivre
les vues, les gains et les paiements, avec un espace admin.

## 1. Structure

```
index.html          Interface et points d'ancrage
style.css           Styles (thème clair/sombre, mobile-first)
src/
  main.js           Point d'entrée, câblage des modules
  config.js         URL/clé Supabase, constante de versement
  utils.js          Helpers purs (échappement, formats, compression image)
  db.js             Client Supabase, Realtime, auth, RPC, Storage
  store.js          État global + bus d'événements
  domain.js         Règles métier (gains, budget, classement)
  events.js         Délégation des clics/changements
  features/         auth, campagnes, clips, paiements
  ui/               navigation, composants, rendu des pages
supabase/schema.sql         Schéma, RLS, RPC sécurisées, Realtime
supabase/migrate_from_docs.sql Migration non destructive depuis `docs`
supabase/admin_audit.sql    Audit admin, historique modération et paiements
```

## 2. Configuration Supabase (base existante)

Ordre **impératif** dans le SQL Editor :

1. **Fais une sauvegarde** (Supabase → Database → Backups, ou exporte la table
   `docs`). Le script de migration est non destructif, mais une sauvegarde
   reste prudent.
2. Exécute `supabase/schema.sql`. Il crée les tables à côté de ton ancienne
   table `docs` **sans la supprimer** et active RLS + Realtime.
3. Exécute ensuite `supabase/migrate_from_docs.sql`. Il copie les campagnes,
   dépôts, clips, profils, payinfos et paiements, puis affiche un décompte
   `docs (source, non supprimée)` à comparer avec les nouvelles tables.
4. Exécute `supabase/admin_audit.sql`. Il ajoute l'historique de modération
   (`reviewed_by`, `reviewed_at`, `review_note`), l'auteur des paiements et la
   table `admin_log` (journal des actions admin), sans supprimer de données.
5. Vérifie le décompte. Si une ligne manque, regarde les filtres du script :
   il ignore les enregistrements dont l'`user_id` n'existe plus dans
   `auth.users` ou dont la campagne référencée est absente.
6. Dans **Authentication → URL Configuration**, ajoute l'URL de ton site
   (ex. `http://localhost:5173/`) dans *Site URL* et *Redirect URLs*.
   L'application utilise `location.origin + location.pathname` comme redirect.
7. Vérifie dans `src/config.js` que `SB_URL` et `SB_KEY` correspondent au projet.
   La clé `publishable` est publique : **la sécurité vient des policies RLS**.
8. Contrôle les admins. Si ta table `admins` existait déjà, elle est conservée.
   Sinon, ajoute un admin :
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin@exemple.com'
   on conflict (user_id) do nothing;
   ```
9. Active l'envoi d'e-mails (confirmation d'inscription et réinitialisation
   de mot de passe) dans Supabase Auth.

> Ne supprime la table `docs` qu'après avoir validé le décompte et testé
> l'application. Une fois supprimée, l'ancien `legacy/app.js` ne fonctionnera
> plus non plus.

## 3. Lancer en local

```bash
npm run dev      # sert le dossier sur http://localhost:5173
npm run check    # vérification syntaxique des modules (Node 20+)
```

> Les modules ES ne fonctionnent pas en `file://` : il faut bien passer par le
> serveur local (ou n'importe quel hébergement statique).

## 4. Déploiement

Héberge simplement le dossier à la racine (Netlify, Vercel static, GitHub Pages,
Nginx…). Aucune étape de build. Pense à ajouter l'URL de production dans les
Redirect URLs Supabase.

## 5. Changements importants par rapport à l'ancienne version

- **Tables dédiées** à la place de la table générique `docs` ; la migration est
  dans `supabase/migrate_from_docs.sql` et ne supprime rien.
- **Refonte visuelle** : hiérarchie typographique renforcée, cartes et
  boutons plus lisibles, focus clavier visibles, animations douces et
  respect de `prefers-reduced-motion`. Aucun nom de classe utilisé par le JS
  n'a changé.
- **RLS obligatoire** : un visiteur non connecté ne peut rien écrire ; les
  écritures d'admin passent par des RPC (`approve_submission`, `set_clip_views`,
  `delete_clip`, `record_payout`) qui revérifient le rôle et les montants.
- **Vrais temps réel** Supabase Realtime à la place du polling de 20 s.
- **Suppression d'une campagne** avec dépôts désormais refusée : il faut la
  **clôturer** via le bouton dédié, pour préserver l'historique financier.
- **Montants saisis dans l'admin** conservés lors des rafraîchissements.
- **Bandeau d'erreur de configuration** rendu visible si Supabase est indisponible.
- **Numéro Mobile Money** réellement protégé par RLS (lecture propriétaire ou admin).

## 6. Parcours utilisateur

- Inscription → e-mail de confirmation → connexion → choix d'un pseudo dans
  « Gains » → dépôt d'un lien → modération admin → vues saisies par l'admin →
  gains calculés → paiement enregistré par l'admin dès 5 000 FCFA.
- Mot de passe oublié : lien envoyé par e-mail, puis écran « Nouveau mot de passe ».
- Admin : bouton « 🎛 Espace admin » en haut (visible uniquement pour les
  `user_id` présents dans `public.admins`).
