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

**Recommandé : jeton d'un utilisateur système.** Le jeton ci-dessus dépend du compte Facebook qui l'a
généré : il cesse de fonctionner si cette personne change de mot de passe ou quitte la page. Pour un
jeton qui ne dépend de personne :

1. business.facebook.com → **Paramètres de l'entreprise → Utilisateurs → Utilisateurs système** →
   **Ajouter** (rôle *Admin*).
2. **Ajouter des éléments** : la page Defenders (contrôle total) et l'application `Defenders Website`.
3. **Générer un nouveau jeton** → application `Defenders Website`, expiration **Jamais**, autorisations
   `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`.
4. Utiliser ce jeton comme `MESSENGER_PAGE_ACCESS_TOKEN`.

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

Avant la revue, vérifier la **page Confidentialité** (adresse donnée à Meta) : elle doit dire quelles
données sont reçues de Messenger et à quoi elles servent. Si elle a été personnalisée dans l'admin
(Paramètres › Pages légales), y ajouter une phrase sur les messages reçus de la page Facebook.

## 7. Publicités « Envoyer un message »

Aucun code à ajouter : l'abonnement `messaging_referrals` suffit. Le site enregistre l'identifiant et le
titre de la publicité d'où vient la conversation.

1. **Ads Manager** → **Create** → objectif **Engagement** (ou **Leads**).
2. Niveau ensemble de publicités : **Conversion location → Messaging apps → Messenger**.
3. Choisir la page Defenders, l'audience, le budget ; dans la publicité, le bouton **Send message**.
4. Facultatif : un modèle de message d'accueil (questions fréquentes : « Quelles formations ? »,
   « Quels prix ? »…). Les clics sur ces réponses arrivent aussi sur le site.

Les messages issus des publicités arrivent dans la même boîte de réception que les autres.
**Admin › Paramètres & footer › Meta & publicités** montre, pour chaque publicité, le nombre de
conversations apportées et combien ont reçu une réponse.

## 8. Pixel Meta (mesure des publicités sur le site)

Aucune variable dans Vercel : tout se règle dans l'admin.

1. business.facebook.com → **Events Manager** → **Connecter des sources de données → Web → Pixel Meta**
   (nom : `Defenders`). Copier l'**identifiant** (15 à 16 chiffres).
2. Site : **Admin › Paramètres & footer › Meta & publicités** → coller l'identifiant → **Enregistrer**.
   Le site envoie alors `PageView` à chaque page et `Lead` à chaque demande d'information, inscription
   ou devis. Les visites de l'équipe connectée ne sont pas comptées. Les pages Cookies et
   Confidentialité mentionnent le Pixel automatiquement (sauf texte personnalisé qui en parle déjà).
3. Vérifier : Events Manager → le Pixel → **Tester les événements** → ouvrir le site dans un navigateur
   où l'on n'est pas connecté à l'admin → les `PageView` arrivent en quelques secondes ; envoyer une
   demande de test → `Lead`.
4. **Paramètres de l'entreprise → Sécurité de la marque → Domaines** : ajouter et vérifier le domaine
   du site (nécessaire pour configurer les événements et pour les campagnes de conversion).
5. Ads Manager : campagne **Leads** ou **Ventes** → objectif de conversion **Lead** sur le Pixel
   `Defenders`.

## 9. Qui répond aux messages

Les messages se lisent et se traitent dans **/admin › Messages**. L'administrateur peut donner cet
accès à un membre de l'équipe : **Admin › Comptes de l'équipe** → droit **Messages** (rôle prêt à
l'emploi « Chargé(e) clientèle » : messages, demandes, devis).

## Règles Meta à connaître

- **Nom de domaine** : si le site passe sur son propre domaine, mettre à jour la **Callback URL** du
  webhook et la **Privacy Policy URL** de l'application avec la nouvelle adresse.
- **Répondre jusqu'à 7 jours** : Meta propose l'étiquette « Human Agent » (autorisation
  `human_agent`, soumise à la revue de l'application). Le site ne l'utilise pas encore : au-delà de
  24 h, répondre depuis Meta Business Suite.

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
