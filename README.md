# Gravity Rift

**La Faille** est une ascension sans fin générée au fil de la montée. Enchaîne les prises au grappin, évite les drones et les plateformes fissurées, et garde de l’avance sur l’onde qui remonte. Les plateformes rétrécissent et l’onde accélère avec l’altitude. Traverse les lasers pendant leur pause ou vise l’ouverture. Les prises orange lâchent après un court délai, indiqué par un anneau qui se vide.

Le score correspond à l’altitude maximale atteinte pendant la tentative. En entraînement, ton record est conservé dans ce navigateur. En ligne, tous les pilotes d’un salon escaladent la même tour et le classement compare leurs records pour la session. Une nouvelle tentative te ramène au sol sans interrompre les autres joueurs.

## Lancer en local

Avec Node.js 22 ou plus récent, depuis la racine du projet :

```sh
npm ci
npm start
```

Ouvre http://localhost:4177 dans deux onglets. Rejoins le même salon dans chacun avec des pseudos différents. Le serveur écoute par défaut sur le port TCP **4177**. Pour en choisir un autre, lance `PORT=5000 npm start`. Le jeu d’entraînement utilise deux bots et fonctionne aussi quand le serveur de partie est indisponible.

- **Bouger** avec Q et D, A et D, ou les flèches.
- **Sauter** avec Espace, Z, W ou ↑.
- **Grappin** en visant un anneau à portée et en maintenant le clic gauche. Relâche pour décrocher. Sur écran tactile, garde le doigt sur l’anneau et utilise les commandes sous l’arène.
- **R** ou **Repartir du sol** relance ta tentative après une chute ou une collision.
- **Échap** quitte la partie.

## Héberger le serveur de partie

Lance `npm ci --omit=dev` puis `npm start` sur un VPS ou un hébergement Node qui prend en charge les WebSockets. Le navigateur communique en **WebSocket sur TCP**. Le serveur valide les commandes, calcule la physique et les scores, puis diffuse l’état de chaque salon. Il accepte jusqu’à huit joueurs par salon. Les salons existent tant qu’un joueur y reste.

Une page HTTPS exige un serveur accessible en **WSS**. Exemple de configuration Caddy sur un VPS, avec un domaine pointant vers le VPS et les ports publics 80 et 443 ouverts :

```caddyfile
jeu.example.org {
    reverse_proxy 127.0.0.1:4177
}
```

L’adresse à renseigner dans le client est `wss://jeu.example.org/play`. Le port de jeu 4177 reste derrière le proxy HTTPS. Avec un hébergeur Node géré, utilise son domaine HTTPS et la variable `PORT` fournie. Si tu veux limiter l’origine des connexions à ton site, fixe par exemple `ALLOWED_ORIGIN=https://utilisateur.github.io` sur le serveur, sans chemin de dépôt.

## Publier le client sur GitHub Pages

1. Dans `docs/config.js`, renseigne l’URL WSS du serveur de partie.
2. Envoie le projet sur ton dépôt GitHub.
3. Dans **Settings → Pages**, choisis **Deploy from a branch**, puis **main** et **/docs**.
4. Sur le site publié, rejoins un salon et copie son lien d’invitation. Le lien transporte le code du salon et l’adresse du serveur. Toute personne pouvant accéder au serveur peut rejoindre le salon avec son code.

GitHub Pages sert le client statique. Le processus Node du serveur de partie tourne sur l’hébergement choisi à l’étape précédente. Le champ **Adresse du serveur** permet aussi de définir l’URL directement depuis le navigateur.
