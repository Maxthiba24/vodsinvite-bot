# Utiliser une image Node.js officielle
FROM node:20-slim

# Installer les dépendances système pour Canvas (si nécessaire sur l'image slim)
RUN apt-get update && apt-get install -y \
    build-essential \
    libcairo2-dev \
    libpango1.0-dev \
    libjpeg-dev \
    libgif-dev \
    librsvg2-dev \
    python3 \
    sqlite3 \
    && rm -rf /var/lib/apt/lists/*

# Créer le répertoire de travail
WORKDIR /app

# Copier les fichiers de dépendances
COPY package.json pnpm-lock.yaml* ./

# Installer pnpm et les dépendances
RUN npm install -g pnpm && pnpm install

# Copier le reste du code
COPY . .

# Créer les dossiers nécessaires
RUN mkdir -p bot/logs

# Exposer le port du site web
EXPOSE 3000

# Commande de démarrage (Lance le bot et le serveur web)
# Note: On utilise un script simple ou on lance les deux via un gestionnaire
CMD ["node", "website/server.js"]
