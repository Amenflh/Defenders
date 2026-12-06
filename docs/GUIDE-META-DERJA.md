# Guide kamel: narbtou el site Defenders b Meta (men 0)

Hetha el guide yebda men 0 w ywassel l kol chay yekhdem: el site el jdid, comptes el équipe, Messenger, Instagram, formulaires el pubs, Pixel, Conversions API, publication 3al page, stats el pubs w WhatsApp.

**Kifech testa3mlou:**
- Mchi bel ordre. Kol étape fiha ✅ **« Kifech ta3ref elli mchet »**: ma tet3addech lel étape elli ba3dha ken ma thabbetech.
- Ken écran ma yjich kif kif (Meta tbaddel el écrans marrat), ab3ath capture.
- Ki tousel l **⏸️ « 9olli »**, a3tini khabar w nverifi men 3andi.

| Chnowa | El adresse |
|---|---|
| El site | `https://defenders-web.vercel.app` |
| Webhook Facebook / Instagram | `https://defenders-web.vercel.app/webhooks/messenger` |
| Webhook WhatsApp | `https://defenders-web.vercel.app/webhooks/whatsapp` |
| Politique de confidentialité | `https://defenders-web.vercel.app/politique-de-confidentialite` |
| Mentions légales | `https://defenders-web.vercel.app/mentions-legales` |
| Connexion mta3 el équipe | `https://defenders-web.vercel.app/espace-equipe` |
| Projet Vercel elli tet7at fih les variables | **defenders-api** (mouch defenders-web) |

> ⚠️ **Les clés (jeton, App Secret, verify token): ma tab3athhom l 7atta 7ad, ma t7ottomch fi GitHub, w ma t7ottomch fi Messenger wala WhatsApp.** 7ottom fi Vercel barka, w khabbi nos5a fi blasa mesoguera (gestionnaire de mots de passe).

---

## Étape 0: chnowa lazmek 9bal ma tebda

- [ ] **Compte Facebook personnel** b **contrôle total** 3al page Defenders.
  - Tverifi: Page Defenders › Paramètres › Accès à la Page. Lazem tal9a esmek ta7t « Personnes ayant accès à Facebook » w 7dhah « Contrôle total ».
- [ ] **Admin fel Business portfolio** mta3 Defenders.
  - Tverifi: business.facebook.com › Paramètres › Utilisateurs › Personnes. Lazem tchouf esmek b rôle **Admin**.
  - Ken el page ma hiya fi 7atta portfolio: a3mel wa7ed (business.facebook.com › Créer un compte), w zid fih el page (Comptes › Pages › Ajouter).
  - Ken el page fi portfolio mta3 chakhs e5er: houwa yzidek **Admin** (Paramètres › Personnes › Inviter).
- [ ] **Accès lel Vercel** (projet `defenders-api`) w lel **GitHub** (`Amenflh/Defenders`).
- [ ] **Compte Instagram professionnel** marbout bel page (ken t7eb Instagram).
- [ ] **Documents mta3 el société** (registre de commerce, matricule fiscal), bech Meta tverifi el business.

---

## Étape 1: 7ott el code el jdid 3al site

El code el jdid el kol (rôles, Meta, Instagram, WhatsApp…) mawjoud fi `ayoubtasks`. El site ma ychoufouch ken ma yet7atech fel branche elli Vercel yaamel menha déploiement (8aleb `main`).

1. GitHub: 7ell **Pull requests** › **New pull request**.
   - **base:** `main` (wala el branche mta3 el production)
   - **compare:** `ayoubtasks`
2. **Create pull request**, ba3d **Merge pull request**, ba3d **Confirm merge**.
3. Vercel yaamel redeploy wa7dou lel 2 projets. Estanna 2–5 d9aye9.
4. Vercel › **defenders-api** › **Deployments** › akher wa7ed (lazem **Ready**) › **Logs**. Thabbet elli el migrations t3addew bla erreur, w lawwej 3la `9e_team_roles` w `9f_meta_channels`.

✅ **Kifech ta3ref elli mchet:**
- `https://defenders-web.vercel.app/espace-equipe` t7ell page « Espace équipe ».
- Tod5el bel compte admin, w fel menu tal9a **« Comptes de l'équipe »**.
- **Paramètres & footer › Meta & publicités** fih panneau **« Liaisons avec Meta »** (kol chay « Non relié » tawa, hetha normal).

---

## Étape 2: comptes el équipe

1. Od5el men `/espace-equipe` bel compte admin.
2. **Comptes de l'équipe** › **Ajouter un membre**.
3. Ikhtar rôle jéhez, wala cochi el droits wa7d wa7d:

| Rôle jéhez | Ychouf w ya3mel |
|---|---|
| Chargé(e) clientèle | messages (Messenger, Instagram, WhatsApp), inscriptions, devis |
| Commercial(e) | devis, demandes |
| Comptable | paiements |
| Pédagogie / Éditeur de contenu | formations, textes, médias |
| Marketing | statistiques, contenu |

4. A3ti el membre: el e-mail, el mot de passe, w el lien `/espace-equipe`.

✅ El membre yod5el w ychouf ken el pages elli 3andou el droit fihom.

---

## Étape 3: compte développeur Meta (marra wa7da)

1. 7ell `https://developers.facebook.com/apps` bel compte Facebook mte3ek.
2. Ken talab inscription (« Commencer » / « S'inscrire »):
   - accepti el conditions;
   - numéro téléphone, w code SMS;
   - e-mail (mte3ek tawa, tbaddlou ba3d ki ykoun 3andkom e-mail pro);
   - rôle: **Développeur**.

✅ Tal9a page « Mes applications » fiha bouton **« Créer une application »**.

---

## Étape 4: a3mel l'application Meta

1. **Créer une application**.
2. **Détails:**
   - **Nom:** `Defenders Website`. Ma t7ottech « Facebook », « Meta » wala « FB » fel esm.
   - **E-mail de contact:** e-mail mte3ek.
3. **Cas d'utilisation:**
   - Ma tcochi **7atta wa7da** men elli cochéin par défaut (API Marketing, publicités pour application, WhatsApp…).
   - 3al isar, **Filtrer par** › **Messagerie professionnelle**.
   - Cochi **ken** el wa7da elli fiha **Messenger** (« Interagir avec la clientèle sur Messenger from Meta »).
   - Lazem tchouf **« 1 cas d'utilisation ajouté »**, ba3d **Suivant**.
4. **Entreprise:** ikhtar el **Business portfolio** mta3 Defenders, ba3d **Suivant**.
5. **Exigences** ba3d **Aperçu**: **Suivant**, ba3d **Créer l'application**, w 7ott el mot de passe Facebook.
6. **Paramètres de l'application › Général** (wala App settings › Basic):

| Champ | Valeur |
|---|---|
| URL de la politique de confidentialité | `https://defenders-web.vercel.app/politique-de-confidentialite` |
| URL des conditions de service | `https://defenders-web.vercel.app/mentions-legales` |
| Suppression des données (URL des instructions) | `https://defenders-web.vercel.app/politique-de-confidentialite` |
| Icône | logo Defenders carré 1024×1024 |
| Catégorie | Éducation |
| Domaines de l'application | `defenders-web.vercel.app` |

   **Enregistrer les modifications.**
7. Fi nafs el page, **Clé secrète** › **Afficher**, w 7ott el mot de passe. Copie el clé.
   - 👉 Hethi **`MESSENGER_APP_SECRET`**.

✅ L'app mawjouda fi « Mes applications », fi mode **Développement**, w el App Secret m5abbi 3andek.

---

## Étape 5: jeton permanent (utilisateur système)

Jeton ma yexpirich, w ma yet3alla9ch b compte 7ad.

1. `business.facebook.com` › **Paramètres** › **Utilisateurs** › **Utilisateurs système** › **Ajouter**.
   - **Nom:** `defenders-site`
   - **Rôle:** **Admin**
2. Ikhtar el utilisateur système, ba3d **Attribuer des éléments** (Assign assets):
   - **Pages** › Defenders › **Contrôle total**;
   - **Applications** › `Defenders Website` › **Contrôle total**;
   - **Comptes publicitaires** › compte mta3 Defenders › **Voir les performances** (lel stats, étape 14).
3. **Générer un nouveau jeton:**
   - **Application:** `Defenders Website`
   - **Expiration:** **Jamais**
   - **Autorisations** (cochi el mawjoudin; elli mouch mawjoudin todhher ba3d ma tzid el use cases fel étapes jéyin, w ta3mel jeton jdid):

| Autorisation | Lchnowa |
|---|---|
| `pages_messaging` | Messenger |
| `pages_manage_metadata` | webhook mta3 el page |
| `pages_show_list` | yal9a el page |
| `pages_read_engagement` | ya9ra el page |
| `instagram_basic`, `instagram_manage_messages` | Instagram (étape 11) |
| `leads_retrieval` | formulaires el pubs (étape 12) |
| `pages_manage_posts` | publication formations (étape 13) |
| `ads_read` | stats el pubs (étape 14) |

4. **Générer**, ba3d **copie el jeton** (yodhher marra wa7da).
   - 👉 Hetha **`MESSENGER_PAGE_ACCESS_TOKEN`**. El site yjib bih wa7dou el jeton mta3 el page.
5. **Page ID:** page Defenders › **À propos** › **Transparence de la Page** (wala business.facebook.com › Comptes › Pages: el numéro ta7t esm el page).
   - 👉 Hetha **`MESSENGER_PAGE_ID`**.

> Ki tzid autorisation jdida ba3d (Instagram, leads…), **a3mel jeton jdid** b nafs el méthode, w baddlou fi Vercel (étape 6) w redeploy.

---

## Étape 6: les variables fi Vercel

1. `vercel.com` › **defenders-api** › **Settings** › **Environment Variables**.
2. Kol variable: **Key**, **Value**, w cochi **Production**, ba3d **Save**.

**Tawa (Messenger):**

| Key | Value |
|---|---|
| `MESSENGER_PAGE_ACCESS_TOKEN` | jeton étape 5.4 |
| `MESSENGER_APP_SECRET` | clé étape 4.7 |
| `MESSENGER_VERIFY_TOKEN` | kelma sirriya tekhtarha enti, 30 7arf wala akther, 7rouf w ar9am, mathalan `dfd-webhook-K8s2Lq9Xv4Pz7Nw1Rt6Yb3` |
| `MESSENGER_PAGE_ID` | Page ID étape 5.5 |

3. **Deployments** › akher wa7ed › **⋯** › **Redeploy**. Bla redeploy, el variables ma yetchafouch.

✅ **Kifech ta3ref elli mchet:** 7ell el lien hetha fel navigateur, w baddel `LE_TOKEN` bel verify token mte3ek:

```
https://defenders-web.vercel.app/webhooks/messenger?hub.mode=subscribe&hub.verify_token=LE_TOKEN&hub.challenge=ok
```

- Lazem yaffichi **ok**.
- **403** ma3neha variable na9sa wala ma 3maltech redeploy.

⏸️ **9olli hna**, w nverifi men 3andi.

---

## Étape 7: arbat el webhook mta3 el page

1. developers.facebook.com › l'app › **Cas d'utilisation** › **Messenger** › **Personnaliser** › **Paramètres de l'API Messenger**.
2. **Configurer les webhooks:**
   - **URL de rappel:** `https://defenders-web.vercel.app/webhooks/messenger`
   - **Vérifier le jeton:** nafs el kelma mta3 `MESSENGER_VERIFY_TOKEN`
   - **Vérifier et enregistrer**
3. **Générer des jetons d'accès** › **Ajouter une page** › Defenders. Hethi tabonni el page.
4. Ta7t el page, **Ajouter des abonnements**, cochi el champs hethom, w **Confirmer**:
   - `messages`
   - `message_echoes`
   - `messaging_postbacks`
   - `messaging_referrals`
   - `leadgen` (formulaires el pubs; ken ma yodhherch tawa, zidou fi étape 12)

✅ El URL t9oul « vérifiée », w el page tchouf 7dheha el champs.

---

## Étape 8: jarreb Messenger (mode Développement)

Fi mode Développement, ken el comptes elli 3andhom rôle fel app ynajmou yab3thou.

1. Zid compte test: l'app › **Rôles de l'application** › **Rôles** › **Ajouter des personnes**, ba3d **Testeur**. El chakhs y9bel el invitation men developers.facebook.com.
2. Men compte 3andou rôle, ab3ath message lel page Defenders.
3. Admin › **Messages**: el conversation todhher b esm el chakhs w badge bleu **Messenger**.
4. Jaweb mel site: el réponse tousel fi Messenger.
5. Jaweb men **Meta Business Suite**: el réponse todhher fel site.

✅ El 4 tests hethom mchew.

---

## Étape 9: Pixel Meta

1. `business.facebook.com` › **Gestionnaire d'événements** (Events Manager) › **Connecter des sources de données** › **Web** › **Pixel Meta**.
   - **Nom:** `Defenders Site`
   - **Site web:** `defenders-web.vercel.app`
   - Ki ytlob « installer le code »: **ma tinstalli chay**, el site deja fih el code.
2. Copie el **ID du Pixel** (15–16 ra9m).
3. Admin › **Paramètres & footer** › **Meta & publicités** › 7ott el ID › **Enregistrer les paramètres**.
4. Jarreb: Events Manager › Pixel › **Tester les événements** › 7ott adresse el site › **Ouvrir le site web**.
   - Jarreb men **navigateur privé**: ki tkoun connecté bel compte équipe, el Pixel ma yetcharjech.

✅ Tchouf **PageView** fi Test events. Ki tab3ath formulaire contact, tchouf **Lead**. Pages Cookies w Confidentialité ywalliw y7kiw 3al Pixel wa7adhom.

---

## Étape 10: Conversions API

El serveur yab3ath el « Lead » l Meta, 7atta ki el Pixel yetbloka (AdBlock, iPhone). Ma tetlobch revue Meta.

1. Events Manager › Pixel `Defenders Site` › **Paramètres** › **API Conversions** › **Générer un jeton d'accès**. Copie-h.
2. Vercel `defenders-api`:
   - `META_CAPI_TOKEN` = el jeton
   - `META_CAPI_TEST_CODE` = el code elli fi **Tester les événements** (mathalan `TEST12345`), mo2a9atan
3. **Redeploy**.
4. Ab3ath demande d'information mel site (navigateur privé).

✅ Fi Test events, **Lead** yodhher marrtin: **Navigateur** w **Serveur**, w Meta t9oul « dédupliqué ».

5. **Ba3d el test: fasakh `META_CAPI_TEST_CODE` mel Vercel w a3mel redeploy.** El admin ywarrik avertissement tant que mawjoud.

---

## Étape 11: Instagram Direct

1. Instagram (application): **Paramètres** › **Compte** › **Passer à un compte professionnel** (ken mouch deja).
2. Arbat Instagram bel page: Page Defenders › **Paramètres** › **Comptes liés** › **Instagram** › **Connecter**.
3. Instagram › **Paramètres** › **Messages et réponses aux stories** › **Outils connectés** › **Autoriser l'accès aux messages**: **active**.
4. developers.facebook.com › l'app › **Cas d'utilisation**:
   - Fel use case Messenger, ken fama partie **Instagram**, zid el compte Instagram.
   - Sinon: **Ajouter un cas d'utilisation** › **Messagerie professionnelle** › use case Instagram (« Gérer les messages… sur Instagram »).
5. **Webhooks** › objet **Instagram**:
   - nafs l'URL `https://defenders-web.vercel.app/webhooks/messenger`
   - nafs el verify token
   - abonne-toi l `messages`, `messaging_postbacks`, `messaging_referrals`
6. A3mel jeton jdid (étape 5) fih `instagram_basic` w `instagram_manage_messages`, baddlou fi Vercel, w redeploy.

✅ Message DM men compte Testeur yodhher fel admin b badge rose **Instagram**, w el réponse tousel fi Instagram.

---

## Étape 12: formulaires el pubs (Lead Ads)

Kol chakhs y3abbi formulaire fi pub Facebook wala Instagram, ywalli **demande d'information** fel admin b badge **« Pub Facebook »**.

1. L'app › **Ajouter un cas d'utilisation** › **Gérer tout sur votre Page** (ken `leads_retrieval` ma fammech).
2. `business.facebook.com` › **Paramètres** › **Intégrations** › **Accès aux prospects** › page Defenders › **Applications** › zid `Defenders Website`.
3. Webhook mta3 el page (étape 7.4): cochi **`leadgen`**.
4. Jeton jdid (étape 5) fih `leads_retrieval`, baddlou fi Vercel, w redeploy.
5. Test: `https://developers.facebook.com/tools/lead-ads-testing` › ikhtar el page w formulaire › **Créer un prospect**.

✅ El prospect yodhher fel admin › **Demandes d'information**, b badge « Pub Facebook ».

---

## Étape 13: publier une formation 3al page

1. Cas d'utilisation **Gérer tout sur votre Page**, w autorisation `pages_manage_posts`. Jeton jdid w redeploy.
2. Admin › **Formations** › 3la formation **publiée** › bouton bleu **Facebook**.
3. Ekteb texte, wala 5allih fére8 (el site yekteb: esm, accroche, w lien el fiche).

✅ Message « Publié sur la page » w lien « Voir le post ».

> Fi mode Développement, el post ynajem ma yodhherch lel public. Yetsalla7 ba3d el revue (étape 15).

---

## Étape 14: stats el pubs fel admin

1. **Ads Manager** › fou9 3al isar, numéro el compte publicitaire (`act_123456789` wala ar9am barka).
2. Thabbet elli el utilisateur système 3andou el compte publicitaire (étape 5.2) w `ads_read`.
3. Vercel `defenders-api`:
   - `META_AD_ACCOUNT_ID` = el numéro
   - `META_ADS_TOKEN` = jeton el utilisateur système (ken nafsou mta3 `MESSENGER_PAGE_ACCESS_TOKEN`, ma lazemch)
4. **Redeploy**.

✅ Admin › Meta & publicités › **Campagnes publicitaires**: el flous elli tsarfet, prospects, conversations w coût par résultat.

---

## Étape 15: revue Meta w passage en Live

Bla hethi, ken el comptes elli 3andhom rôle ynajmou yab3thou. **Lazem lel clients el kol.**

1. **Vérification de l'entreprise:** business.facebook.com › **Paramètres** › **Centre de sécurité** › **Commencer la vérification**.
   - Registre de commerce, matricule fiscal, adresse, téléphone.
   - Takhou men ayyem l jem3tin.
2. **Examen de l'application** › **Autorisations et fonctionnalités** › **Accès avancé**. Otlob kol autorisation testa3melha:

| Autorisation | Sharh (copie-colle) | Vidéo (1–2 d9aye9) |
|---|---|---|
| `pages_messaging` | « Nous répondons depuis l'espace admin de notre site aux messages envoyés à notre page Defenders. » | message lel page › yousel fel admin › réponse › tousel fi Messenger |
| `instagram_manage_messages` | « Même usage pour les messages Instagram Direct de notre compte. » | nafs el 7aja b Instagram |
| `leads_retrieval` | « Les prospects de nos formulaires publicitaires sont enregistrés dans notre espace admin pour être rappelés. » | test lead › yodhher fel admin |
| `pages_manage_posts` | « Nous publions nos nouvelles formations sur notre page depuis l'admin. » | bouton Facebook › post 3al page |
| `ads_read` | « Nous affichons les dépenses et résultats de nos campagnes dans notre tableau de bord interne. » | page Campagnes fel admin |
| `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list` | « Nécessaires pour recevoir les webhooks de notre page. » | nafs vidéo Messenger |

3. Ba3d el accord: fou9 fel app, **Mode de l'application: Développement › En ligne** (Live).

✅ Compte ma 3andou 7atta rôle yab3ath message lel page, w yodhher fel admin.

---

## Étape 16: WhatsApp (ki tkoun 7adher)

**9bal ma tebda:**
- **Numéro dédié:** numéro marbout bel API ma tnajemch testa3mlou fel application WhatsApp 3al téléphone (sauf ken Meta tproposilek « coexistence »).
- **Carte bancaire:** Meta tkhallas 3al messages elli tab3athhom. Réponse dakhel 24 se3a: bélech wala ta9riban bélech. Messages marketing ba3d 24 se3a: ~0.07 DT el message.
- **Business vérifié** (étape 15.1).

1. developers.facebook.com › **Créer une application** (app **jdida**: `Defenders WhatsApp`) › use case **« Tisser des liens avec votre clientèle via WhatsApp »** › portfolio Defenders.
2. **WhatsApp** › **Configuration de l'API** › **Ajouter un numéro de téléphone**:
   - nom affiché: `Defenders`
   - vérification par SMS
   - copie el **ID du numéro de téléphone** (Phone number ID, mouch el numéro)
3. Utilisateur système (étape 5): zid l'app `Defenders WhatsApp` w compte WhatsApp, w a3mel jeton jdid (expiration **Jamais**) b `whatsapp_business_messaging` w `whatsapp_business_management`.
4. App `Defenders WhatsApp` › Paramètres › Général › **Clé secrète** (copie).
5. Vercel `defenders-api`:

| Key | Value |
|---|---|
| `WHATSAPP_ACCESS_TOKEN` | jeton étape 16.3 |
| `WHATSAPP_PHONE_NUMBER_ID` | ID étape 16.2 |
| `WHATSAPP_APP_SECRET` | clé étape 16.4 |
| `WHATSAPP_VERIFY_TOKEN` | kelma sirriya jdida (30+ 7arf) |

   **Redeploy.**
6. **WhatsApp** › **Configuration** › **Webhook** › **Modifier**:
   - URL: `https://defenders-web.vercel.app/webhooks/whatsapp`
   - verify token: `WHATSAPP_VERIFY_TOKEN`
   - **Vérifier et enregistrer**, ba3d champ **messages** › **S'abonner**
7. **Moyen de paiement:** business.facebook.com › Paramètres › Paiements › zid carte, w arbatha b compte WhatsApp.
8. **Revue:** `whatsapp_business_messaging` (sharh w vidéo kima Messenger), ba3d **En ligne**.

✅ Message WhatsApp lel numéro yodhher fel admin b badge vert **WhatsApp**, w el réponse tousel.

---

## Kol nhar: kifech testa3mlou

- **Messages:** Admin › Messages. Messenger, Instagram w WhatsApp fi blasa wa7da, badge 3la kol wa7d.
  - Tnajem tjaweb **24 se3a** ba3d akher message mta3 el client. El site ywarrik 9addech b9a.
  - Ba3d 24 se3a: jaweb men Business Suite (Messenger, Instagram) wala application WhatsApp Business.
- **Prospects mel pubs:** Admin › Demandes d'information, badge « Pub Facebook ».
- **Pubs:** Admin › Meta & publicités: stats el campagnes, w conversations elli jew men kol pub.
- **Formation jdida:** bouton **Facebook** fel lista mta3 el formations.

---

## Checklist finale

- [ ] Étape 1: merge w migrations
- [ ] Étape 2: comptes el équipe
- [ ] Étapes 3–8: Messenger yekhdem (test)
- [ ] Étape 9: Pixel (PageView + Lead)
- [ ] Étape 10: Conversions API (Serveur + dédupliqué), w `META_CAPI_TEST_CODE` tfasakh
- [ ] Étape 11: Instagram
- [ ] Étape 12: Lead Ads
- [ ] Étape 13: publication
- [ ] Étape 14: stats
- [ ] Étape 15: vérification entreprise w revue w Live
- [ ] Étape 16: WhatsApp (ki tkoun 7adher)
- [ ] Admin › **Liaisons avec Meta**: kol chay « Relié »

---

## Ken t'ti7 fi mochkla

| El mochkla | 3lech | El 7al |
|---|---|---|
| Lien webhook (étape 6) ya3ti 403 | variable na9sa wala ma 3maltech redeploy | thabbet el 4 variables fi **defenders-api**, w redeploy |
| « L'URL n'a pas pu être validée » fi Meta | verify token mouch kif kif, wala redeploy ma sarech | copie-colle nafs el kelma, redeploy, 3awed |
| Messages ma youslouch | page mouch abonnée wala compte bla rôle (mode Dév) | 3awed étape 7.3–7.4, jarreb b Testeur |
| Conversation bla esm | jeton na9ès autorisations | jeton jdid (étape 5) w redeploy |
| Réponse mel site refusée | fatet 24 se3a | jaweb men Business Suite / WhatsApp Business |
| Instagram ma yousel chay | « Autoriser l'accès aux messages » mtaffi | étape 11.3 |
| Prospect ma yodhherch | « Accès aux prospects » ma fihech l'app, wala `leadgen` mouch cochi | étape 12.2–12.3 |
| Bouton Facebook: « refusé » | ma famech `pages_manage_posts` | étape 13.1 |
| Stats: « Meta refuse la lecture » | compte publicitaire mouch fel utilisateur système, wala ma famech `ads_read` | étape 5.2 w 14 |
| Lead ma yodhherch « Serveur » | `META_CAPI_TOKEN` na9ès wala Pixel ID mouch fel admin | étape 9.3 w 10 |
| Page « Comptes de l'équipe » ma t5dmech | migrations ma t3addewech | étape 1.4 |

**Fel admin › Meta & publicités › Liaisons avec Meta**, tchouf chnowa relié w chnowa na9ès, w esm el variable el na9sa.
