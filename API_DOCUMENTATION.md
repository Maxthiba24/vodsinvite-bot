# 🌐 Documentation de l'API d'Économie Partagée (VodsInvite)

Cette API permet d'interconnecter le système de pièces de votre bot VodsInvite avec n'importe quel autre bot ou service externe.

---

## 🔐 1. Sécurité et Authentification

L'API est protégée par deux mécanismes :
1.  **Clé d'API (x-api-key)** : Vous devez fournir une clé secrète dans les headers de chaque requête.
2.  **Rate Limiting** : Limité à 100 requêtes par 15 minutes par IP pour éviter les abus.

**Configuration :**
Dans votre fichier `.env`, définissez votre clé :
`INTERNAL_API_KEY=votre_cle_secrete_ici`

---

## 🛠️ 2. Endpoints Disponibles

### A. Récupérer le solde d'un utilisateur
**URL :** `GET /api/internal/balance/:guildId/:userId`
**Headers :** `x-api-key: votre_cle_secrete_ici`

**Réponse (JSON) :**
```json
{
  "user_id": "123456789",
  "guild_id": "987654321",
  "coins": 1500,
  "streak": 5,
  "last_daily": "2026-06-20T12:00:00Z"
}
```

### B. Modifier le solde d'un utilisateur
**URL :** `POST /api/internal/balance/update`
**Headers :** 
- `x-api-key: votre_cle_secrete_ici`
- `Content-Type: application/json`

**Corps de la requête (JSON) :**
```json
{
  "userId": "123456789",
  "guildId": "987654321",
  "amount": 50,
  "reason": "Récompense mini-jeu externe"
}
```
*Note : Utilisez un nombre négatif pour retirer des pièces.*

---

## 🚀 3. Exemple d'utilisation (JavaScript / Discord.js)

Voici comment appeler cette API depuis un autre bot :

```javascript
const fetch = require('node-fetch');

async function addCoinsToUser(userId, guildId, amount) {
    const response = await fetch('https://votre-url-api.com/api/internal/balance/update', {
        method: 'POST',
        headers: {
            'x-api-key': 'votre_cle_secrete_ici',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            userId: userId,
            guildId: guildId,
            amount: amount,
            reason: 'Gain depuis Bot Externe'
        })
    });

    const data = await response.json();
    if (data.success) {
        console.log(`Nouveau solde : ${data.new_balance}`);
    }
}
```

---

## 🌍 4. Accès à distance (Gratuit)

Si votre bot tourne en local, utilisez **Cloudflare Tunnel** pour exposer l'API :
1. Installez `cloudflared`.
2. Lancez : `cloudflared tunnel --url http://localhost:3000`
3. Utilisez l'URL fournie par Cloudflare dans vos autres bots.
