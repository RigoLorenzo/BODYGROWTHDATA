# Accesso con Google e Apple

Dominio di produzione: `https://bodygrowthdata.vercel.app`.
Un pulsante compare in `/login` e `/register` solo quando tutte le variabili del suo provider
hanno un valore reale su Vercel (Settings → Environment Variables, Production e Preview).
Dopo aver cambiato le variabili serve un nuovo deploy (Deployments → Redeploy).

## Google

1. [Google Cloud Console](https://console.cloud.google.com/) → crea/seleziona un progetto.
2. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding/Audience):
   - tipo utente **External**, nome app "BodyGrowth", email di supporto;
   - dominio autorizzato: `bodygrowthdata.vercel.app`;
   - link a informativa privacy: `https://bodygrowthdata.vercel.app/privacy`;
   - scope: solo `openid`, `email`, `profile` (non richiedono verifica Google);
   - **Publishing status → Publish app (In production)**. In stato *Testing* possono
     accedere solo gli utenti aggiunti come test user: tutti gli altri vengono bloccati.
3. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origins: `https://bodygrowthdata.vercel.app` (e `http://localhost:3000` per lo sviluppo);
   - Authorized redirect URIs: `https://bodygrowthdata.vercel.app/api/auth/callback/google`
     (e `http://localhost:3000/api/auth/callback/google`).
4. Su Vercel: `GOOGLE_CLIENT_ID` (finisce con `.apps.googleusercontent.com`) e `GOOGLE_CLIENT_SECRET` (inizia con `GOCSPX-`).

## Apple

Serve un account Apple Developer Program a pagamento.

1. **Certificates, Identifiers & Profiles → Identifiers → App IDs**: crea un App ID
   (es. `app.bodygrowth`) con la capability **Sign in with Apple** attiva.
2. **Identifiers → Services IDs**: crea un Services ID (es. `app.bodygrowth.signin`) → è `APPLE_CLIENT_ID`.
   Attiva *Sign in with Apple* → Configure:
   - Primary App ID: quello del passo 1;
   - Domains: `bodygrowthdata.vercel.app`;
   - Return URLs: `https://bodygrowthdata.vercel.app/api/auth/callback/apple`.
   Apple non accetta `localhost`: si prova solo su un dominio HTTPS.
3. **Keys → +**: chiave con *Sign in with Apple* (collegata all'App ID) → scarica il file `.p8`
   (si scarica una sola volta). L'ID della chiave è `APPLE_KEY_ID`.
4. `APPLE_TEAM_ID`: in alto a destra su developer.apple.com (10 caratteri).
5. Su Vercel: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`
   (incolla tutto il contenuto del `.p8`, righe `-----BEGIN/END PRIVATE KEY-----` comprese).

Il client secret (JWT firmato con la chiave `.p8`) è generato dall'app a runtime e rinnovato
da solo: non va creato a mano né rinnovato ogni 6 mesi.

## Note tecniche

- Account esistenti: chi si è registrato con email e password e poi usa Google/Apple con la
  stessa email ritrova il proprio account (il provider verifica l'email).
- Apple risponde con un POST da `appleid.apple.com`: i cookie di `state`/`nonce` sono
  `SameSite=None; Secure` (vedi `src/lib/oauth/cookies.ts`), altrimenti il callback fallirebbe.
- Google blocca l'accesso dai browser interni di alcune app (Instagram, Facebook, TikTok):
  va aperto il sito in Safari/Chrome.
