# Plan de test — BéninArtclip

À suivre après avoir appliqué `supabase/schema.sql`, puis
`supabase/migrate_from_docs.sql` et `supabase/admin_audit.sql` dans ton projet
Supabase existant.

## A. À faire de ton côté dans Supabase (une seule fois)

1. Sauvegarder la base (ou au moins la table `docs`).
2. SQL Editor → exécuter `supabase/schema.sql`.
3. SQL Editor → exécuter `supabase/migrate_from_docs.sql`.
4. SQL Editor → exécuter `supabase/admin_audit.sql`.
5. Lire le décompte final : les lignes `docs (source, non supprimée)` doivent
   être >= aux lignes des nouvelles tables. Si une ligne manque, c'est
   qu'elle référence un `auth.users` ou une campagne introuvable.
6. Authentication → URL Configuration : ajouter
   `http://localhost:5173/` dans **Site URL** et **Redirect URLs**.
7. Authentication → Providers → Email : garder la confirmation activée et
   vérifier que les e-mails partent bien.
8. Vérifier/créer un admin :
   ```sql
   select user_id from public.admins;
   -- sinon :
   insert into public.admins (user_id)
   select id from auth.users where email = 'TON_ADMIN@EXEMPLE.COM'
   on conflict (user_id) do nothing;
   ```
9. Vérifier les politiques actives :
   ```sql
   select tablename, policyname, cmd, roles
   from pg_policies
   where schemaname = 'public'
   order by tablename, policyname;
   ```

## A2. Créer les deux comptes de test

Il faut **deux comptes Supabase distincts**, donc **deux sessions distinctes**.
Deux onglets du même navigateur partagent le même `localStorage` : tu serais
connecté comme le dernier compte login. Utilise **une fenêtre normale + une
fenêtre privée/incognito**, ou deux navigateurs différents.

### Compte clippeur
1. Fenêtre normale → `http://localhost:5173/` → « Connexion » → « M’inscrire comme clippeur ».
2. `clippeur.test@exemple.com` + mot de passe (6 caractères min.).
3. Confirme l'e-mail (ou désactive temporairement la confirmation dans
   Supabase → Authentication → Providers → Email).
4. Connecte-toi, puis dans **Gains** renseigne un pseudo et un numéro Mobile Money.

### Compte admin
1. Fenêtre privée → même URL → inscris `admin.test@exemple.com` (ou utilise
   un compte existant de ta base).
2. Dans le SQL Editor, déclare-le admin :
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'admin.test@exemple.com'
   on conflict (user_id) do nothing;
   ```
3. Recharge la page dans la fenêtre privée (F5). Le bouton
   **« 🎛 Espace admin »** doit apparaître en haut.
4. S'il n'apparaît pas :
   ```sql
   select u.email, a.user_id
   from public.admins a join auth.users u on u.id = a.user_id;
   ```
   Puis regarde la console du navigateur (ligne `[auth] statut admin indisponible`).

## B. Lancer l'application

```bash
npm run dev
# ouvrir http://localhost:5173
```

Ouvre la console du navigateur : il ne doit **pas** y avoir d'erreur rouge
au chargement (hors avertissements Supabase de routine).

## C. Scénarios à tester

### 1. Visiteur non connecté
- [ ] Les campagnes s'affichent.
- [ ] Clic sur une campagne → détail avec brief, tarif, budget.
- [ ] Clic sur « Déposer un clip » → redirection vers la connexion.
- [ ] Aucune écriture possible depuis la console avec la clé anon (RLS).

### 2. Inscription / connexion
- [ ] Inscription avec un nouvel e-mail → message « Vérifie ton e-mail ».
- [ ] Confirmation via le lien reçu → connexion possible.
- [ ] Mauvais mot de passe → message « E-mail ou mot de passe incorrect. ».
- [ ] Connexion → « Déconnexion » apparaît en haut.
- [ ] Après connexion depuis « Déposer », on revient bien sur le dépôt.

### 3. Mot de passe oublié
- [ ] Clic sur « Mot de passe oublié ? » sans e-mail → message invitant à le saisir.
- [ ] Avec l'e-mail → message de confirmation, e-mail reçu.
- [ ] Lien du mail → écran « Nouveau mot de passe ».
- [ ] Nouveau mot de passe → connexion avec le nouveau mot de passe.

### 4. Profil clippeur
- [ ] Aller dans « Gains » → renseigner pseudo + numéro Mobile Money → enregistrer.
- [ ] Le pseudo apparaît en haut de l'accueil et dans le classement.
- [ ] Le numéro Mobile Money n'est visible que dans l'espace admin.

### 5. Dépôt de clip
- [ ] URL invalide → refus.
- [ ] URL valide sur une campagne active → « Clip envoyé ! ».
- [ ] Renvoyer la même URL → refus du doublon.
- [ ] Campagne clôturée absente de la liste de dépôt.

### 6. Espace admin
- [ ] Le bouton « 🎛 Espace admin » n'apparaît que pour le compte admin.
- [ ] Modération : valider un clip → il apparaît dans « Clips validés ».
- [ ] Refuser un clip → statut « Refusé » chez le clippeur.
- [ ] Saisir des vues → gains recalculés.
- [ ] Mettre des vues qui dépassent le budget → refus avec message.
- [ ] Paiement supérieur au solde → refus.
- [ ] Paiement inférieur ou égal au solde → enregistré et visible chez le clippeur.
- [ ] Saisir un montant puis attendre une mise à jour Realtime → le montant saisi n'est pas perdu.
- [ ] Clôturer une campagne → elle passe dans « Terminées ».
- [ ] Modifier une campagne existante → les champs se pré-remplissent, puis les changements sont enregistrés.
- [ ] Le bouton « Supprimer » n'est plus proposé ; seule la clôture est accessible.
- [ ] Upload d'une photo de campagne → image visible sur la carte.
- [ ] Après validation/refus, l'historique de modération affiche le statut, la date, l'auteur et le motif.
- [ ] Après un paiement, l'historique des paiements affiche le montant, la date et l'auteur.
- [ ] Le journal d'administration affiche les actions (validation, refus, vues, retrait, paiement).
- [ ] Chaque action sensible (paiement, validation, refus, retrait, clôture) demande une confirmation.

### 7. Temps réel (deux onglets)
- [ ] Onglet A = clippeur, onglet B = admin.
- [ ] L'admin valide un clip → notification chez le clippeur en < 2 s.
- [ ] L'admin saisit des vues → gains mis à jour chez le clippeur sans recharger.

### 8. Interface
- [ ] Thème clair/sombre suit le réglage du système.
- [ ] Navigation basse active sur la bonne section.
- [ ] Bandeau jaune visible si `SB_URL`/`SB_KEY` sont invalides.
- [ ] Tabulation clavier avec anneau de focus visible.

## D. Requêtes de contrôle après test

```sql
select 'campaigns' t, count(*) from public.campaigns
union all select 'submissions', count(*) from public.submissions
union all select 'clips', count(*) from public.clips
union all select 'payouts', count(*) from public.payouts
union all select 'clippers', count(*) from public.clippers
union all select 'admins', count(*) from public.admins;

-- Derniers événements
select id, status, created_at from public.submissions order by created_at desc limit 5;
select id, views, created_at from public.clips order by created_at desc limit 5;
select user_id, amount, created_at from public.payouts order by created_at desc limit 5;
```

Si tout est vert, on pourra passer au commit initial et au déploiement.
