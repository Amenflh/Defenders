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
4. Utiliser ce jeton comme `MESSENGER_PAGE_ACCESS_TOKEN` : le site en déduit lui-même le jeton de la
   page. Si l'utilisateur système a accès à plusieurs pages, ajouter `MESSENGER_PAGE_ID` (identifiant
   de la page Defenders).
5. Pour la publication des formations et les formulaires de pubs (§11, §12), ajouter aussi les
   autorisations `pages_manage_posts` et `leads_retrieval` ; pour les statistiques (§13), `ads_read`
   et le compte publicitaire dans **Ajouter des éléments**.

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

## 10. Instagram Direct

Les messages privés du compte Instagram de Defenders arrivent dans la même boîte (badge rose
« Instagram »), et la réponse part sur Instagram. Aucune variable en plus.

1. Le compte Instagram doit être **professionnel** et **relié à la page Facebook** (Instagram →
   Paramètres → Compte professionnel → Page connectée).
2. Dans l'application Meta, Messenger : ajouter le compte Instagram (**Instagram settings** / « Ajouter
   un compte Instagram ») et accepter `instagram_basic` et `instagram_manage_messages`.
3. **Webhooks** → objet **Instagram** → même Callback URL `https://<domaine>/webhooks/messenger`, même
   verify token → s'abonner à `messages`, `messaging_postbacks`, `messaging_referrals`.
4. Dans l'application Instagram : **Paramètres → Messages → Outils connectés → Autoriser l'accès aux
   messages** (sinon Meta n'envoie rien).
5. Revue Meta : demander `instagram_manage_messages` avec la même vidéo que pour Messenger.

## 11. Formulaires des publicités (Lead Ads)

Chaque formulaire instantané rempli depuis une publicité Facebook ou Instagram devient une **demande
d'information** dans l'admin, avec le badge « Pub Facebook » (campagne et publicité au survol). L'équipe
reçoit l'e-mail habituel ; le prospect reçoit l'accusé de réception s'il a donné son e-mail.

1. Autorisation `leads_retrieval` (et `pages_manage_metadata`) sur le jeton de la page.
2. **Webhooks** → objet **Page** → s'abonner aussi au champ **`leadgen`**.
3. business.facebook.com → **Paramètres → Intégrations → Accès aux prospects** : autoriser
   l'application `Defenders Website` (sinon Meta refuse la lecture des réponses).
4. Test : **developers.facebook.com/tools/lead-ads-testing** → choisir la page et un formulaire →
   « Créer un prospect » → il apparaît dans Admin › Demandes d'information.

Questions reconnues : prénom, nom, nom complet, e-mail, téléphone, ville. Les autres questions sont
recopiées dans le message de la demande.

## 12. Publier une formation sur la page

**Admin › Formations** → bouton **Facebook** sur une formation publiée : un post part sur la page avec le
lien de sa fiche (Facebook affiche l'image et le titre de la page). Texte libre, ou par défaut : nom,
accroche et lien. Autorisation `pages_manage_posts` requise (revue Meta).

## 13. Conversions API

Le serveur envoie lui-même « Lead » (demande d'information, inscription, devis) et
« CompleteRegistration » (création de compte) à Meta, avec le même identifiant d'événement que le Pixel :
Meta ne compte qu'une fois, et les visiteurs dont le navigateur bloque le Pixel (bloqueurs de pubs,
iPhone) sont quand même comptés. E-mail, téléphone, nom et ville partent hachés (SHA-256).

1. **Events Manager** → votre Pixel → **Paramètres** → **Conversions API** → **Générer un jeton
   d'accès**.
2. Vercel `defenders-api` : `META_CAPI_TOKEN` = ce jeton. Le Pixel doit être renseigné dans l'admin
   (§8). Redéployer.
3. Vérification : **Test events** → copier le code (ex. `TEST12345`) → `META_CAPI_TEST_CODE` dans
   Vercel → redéployer → envoyer une demande depuis le site : l'événement « Lead » apparaît avec la
   source « Serveur ». **Retirer ensuite `META_CAPI_TEST_CODE`** et redéployer.

## 14. Statistiques des campagnes dans l'admin

Admin › Paramètres › **Meta & publicités** → « Campagnes publicitaires » : dépense, clics, prospects,
conversations Messenger et coût par résultat, sur 7, 30 ou 90 jours (lecture seule).

1. Identifiant du compte publicitaire : Ads Manager, en haut à gauche (`act_123…` ou les chiffres).
2. Vercel `defenders-api` : `META_AD_ACCOUNT_ID`. Le jeton : `META_ADS_TOKEN` (utilisateur système avec
   `ads_read` et le compte publicitaire en élément), sinon le jeton de la page s'il a ces droits.

## 15. WhatsApp Business

Les messages WhatsApp arrivent dans la même boîte (badge vert « WhatsApp »), la réponse part sur
WhatsApp. **Attention : un numéro relié à l'API ne peut plus être utilisé dans l'application WhatsApp
Business du téléphone** (sauf « coexistence » si Meta la propose pour ce numéro) — prendre un numéro
dédié si besoin.

1. Application Meta (de préférence une **deuxième application**, use case « Tisser des liens avec votre
   clientèle via WhatsApp ») → portefeuille business Defenders (vérifié).
2. **WhatsApp → API Setup** → **Add phone number** → nom affiché « Defenders », vérification du numéro
   par SMS → noter le **Phone number ID**.
3. Jeton permanent : utilisateur système (§2) avec l'application WhatsApp et le compte WhatsApp en
   éléments, autorisations `whatsapp_business_messaging`, `whatsapp_business_management`.
4. Vercel `defenders-api` : `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, et si c'est une autre
   application que Messenger : `WHATSAPP_APP_SECRET` (son App Secret). `WHATSAPP_VERIFY_TOKEN` est
   facultatif (sinon celui de Messenger). Redéployer.
5. **WhatsApp → Configuration → Webhook** : `https://<domaine>/webhooks/whatsapp`, même verify token →
   **Verify and save** → champ **messages** → **Subscribe**.
6. Paiement : WhatsApp → moyen de paiement dans le portefeuille business (voir la tarification Meta).

Comme sur Messenger : réponse libre seulement dans les 24 h qui suivent le dernier message du client.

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

L'état de chaque liaison (relié / non relié, variable manquante) s'affiche dans **Admin › Paramètres ›
Meta & publicités › Liaisons avec Meta**.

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
