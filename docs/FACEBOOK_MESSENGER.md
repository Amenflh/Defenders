# Relier la page Facebook Defenders au site (Messenger + publicités)

Le code est déjà en production : il ne reste que la configuration chez Meta et dans Vercel.
Une fois relié, chaque message envoyé à la page (y compris depuis une publicité « Envoyer un message »)
arrive dans la boîte de réception de l'admin du site, et l'admin peut répondre depuis le site.

| Élément | Valeur |
| --- | --- |
| Adresse du webhook (Callback URL) | `https://defenders-web.vercel.app/webhooks/messenger` |
| Politique de confidentialité | `https://defenders-web.vercel.app/politique-de-confidentialite` |
| Projet Vercel où mettre les variables | `defenders-api` (pas `defenders-web`) |

Prérequis : être **administrateur de la page** Defenders (avec un accès complet) et avoir un compte
**Meta for Developers** (developers.facebook.com, connexion avec le compte Facebook).

---

## 1. Créer l'application Meta

1. developers.facebook.com → **My Apps** → **Create App**.
2. Nom : `Defenders Website` ; e-mail de contact : celui de Defenders.
3. Cas d'usage : **« Engage with customers on Messenger from Meta »** (Messenger).
4. Portefeuille d'entreprise (Business portfolio) : celui de Defenders. S'il n'existe pas, le créer sur
   business.facebook.com et y ajouter la page.
5. **App settings → Basic** :
   - **Privacy Policy URL** : l'adresse du tableau ci-dessus ;
   - **Category** : Education (ou Business) ;
   - **App icon** : le logo Defenders (1024 × 1024) ;
   - **Save changes**.
6. Sur la même page, **App Secret** → *Show* : c'est la valeur de `MESSENGER_APP_SECRET`.

## 2. Jeton de la page

1. Dans l'application : **Use cases → Messenger → Customize → Messenger API Settings**.
2. Section **Generate access tokens** → **Add Page** → choisir la page Defenders → accepter toutes les
   autorisations demandées (gestion des messages de la page, etc.).
3. **Generate** à côté de la page → copier le jeton : c'est `MESSENGER_PAGE_ACCESS_TOKEN`.
   Il n'est affiché qu'une fois ; en cas de perte, en générer un nouveau.

## 3. Mettre les variables dans Vercel

vercel.com → projet **defenders-api** → **Settings → Environment Variables** → environnement **Production** :

| Nom | Valeur |
| --- | --- |
| `MESSENGER_PAGE_ACCESS_TOKEN` | jeton de l'étape 2 |
| `MESSENGER_APP_SECRET` | App Secret de l'étape 1 |
| `MESSENGER_VERIFY_TOKEN` | mot de passe inventé, long (30 caractères ou plus, lettres et chiffres) |

Puis **Deployments** → dernier déploiement de production → **⋯ → Redeploy** (ou `npx vercel deploy --prod`
dans `backend/`). Sans redéploiement, l'API ne voit pas les nouvelles variables et Meta reçoit « 403 ».

Ne jamais mettre ces valeurs dans Git, dans un e-mail ou dans une discussion.

## 4. Brancher le webhook

1. **Messenger API Settings → Configure webhooks** :
   - **Callback URL** : `https://defenders-web.vercel.app/webhooks/messenger`
   - **Verify token** : exactement la valeur de `MESSENGER_VERIFY_TOKEN`
   - **Verify and save**. Erreur ? → voir « Dépannage ».
2. Dans **Generate access tokens**, à côté de la page : **Add subscriptions** → cocher
   `messages`, `message_echoes`, `messaging_postbacks`, `messaging_referrals` → **Confirm**.

## 5. Tester (mode développement)

Tant que l'application est en mode **Development**, seuls les comptes ayant un rôle dans l'application
(Admin, Developer, Tester : **App roles → Roles**) peuvent écrire à la page via l'application.

1. Avec un compte qui a un rôle, envoyer un message à la page (Messenger ou facebook.com/la-page).
2. Sur le site : **/admin** → boîte de réception : la conversation apparaît en quelques secondes,
   avec le nom du contact.
3. Répondre depuis le site : la réponse arrive dans Messenger chez le contact.
4. Répondre depuis Meta Business Suite : la réponse apparaît aussi sur le site (« échos »).

## 6. Passer en production (tous les clients)

1. **App Review → Permissions and features** : demander l'**accès avancé** à `pages_messaging`
   (et à `pages_manage_metadata` si demandé). Meta exige :
   - une description de l'usage : « Répondre aux messages que les clients envoient à la page Defenders
     depuis l'espace d'administration du site » ;
   - une courte vidéo d'écran : un message envoyé à la page, reçu dans /admin, réponse depuis le site,
     réponse reçue dans Messenger.
2. **Business verification** du portefeuille Defenders (Business Settings → Security Center) :
   documents de l'entreprise (registre de commerce, matricule fiscal…).
3. Après validation : en haut de l'application, passer **App Mode** de *Development* à **Live**.

Comptez de quelques jours à deux semaines pour la revue Meta.

## 7. Publicités « Envoyer un message »

Aucun code à ajouter : l'abonnement `messaging_referrals` suffit. Le site enregistre l'identifiant et le
titre de la publicité d'où vient la conversation.

1. **Ads Manager** → **Create** → objectif **Engagement** (ou **Leads**).
2. Niveau ensemble de publicités : **Conversion location → Messaging apps → Messenger**.
3. Choisir la page Defenders, l'audience, le budget ; dans la publicité, le bouton **Send message**.
4. Facultatif : un modèle de message d'accueil (questions fréquentes : « Quelles formations ? »,
   « Quels prix ? »…). Les clics sur ces réponses arrivent aussi sur le site.

Les messages issus des publicités arrivent dans la même boîte de réception que les autres.

## Règles Meta à connaître

- **Fenêtre de 24 heures** : la page ne peut répondre librement que dans les 24 h qui suivent le dernier
  message du client. Au-delà, l'envoi est refusé par Meta.
- Si un administrateur change son mot de passe Facebook, quitte la page ou retire l'application,
  le jeton peut être invalidé : refaire l'étape 2, mettre à jour la variable dans Vercel et redéployer.
- Le webhook ne reçoit que la page abonnée à l'étape 4.

## Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| « The URL couldn't be validated » à l'étape 4 | Variables absentes ou API non redéployée ; verify token différent | Vérifier les 3 variables dans `defenders-api`, redéployer, recopier le verify token |
| Messages absents de /admin | Page non abonnée, ou expéditeur sans rôle (mode Development) | Refaire l'étape 4.2 ; tester avec un compte Admin/Tester |
| Conversation sans nom de contact | Jeton expiré ou autorisations manquantes | Régénérer le jeton (étape 2) |
| Réponse depuis le site refusée | Plus de 24 h depuis le dernier message du client | Répondre depuis Business Suite avec une étiquette de message, ou attendre que le client réécrive |
| Erreurs 401 dans les journaux Vercel de l'API | `MESSENGER_APP_SECRET` faux | Recopier l'App Secret (étape 1.6) et redéployer |

Vérification manuelle (remplacer `LE_TOKEN`) : l'adresse
`https://defenders-web.vercel.app/webhooks/messenger?hub.mode=subscribe&hub.verify_token=LE_TOKEN&hub.challenge=ok`
doit afficher `ok`. Elle affiche une page d'erreur 403 tant que la configuration est incomplète.
