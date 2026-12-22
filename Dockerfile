# syntax=docker/dockerfile:1

# ── Étape 1 : installation et compilation ───────────────────────────────────
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Prisma a besoin d'OpenSSL ; pnpm vient de corepack, à la version du projet.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

# Le schéma Prisma d'abord : le postinstall du projet lance `prisma generate`.
COPY package.json pnpm-lock.yaml prisma.config.ts ./
COPY prisma ./prisma

# `prisma generate` lit DATABASE_URL sans s'y connecter : une valeur factice,
# pour cette commande seulement, suffit. Rien n'en reste dans l'image.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
  pnpm install --frozen-lockfile

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm run build

# Ne garde que les dépendances de production (la CLI Prisma en fait partie,
# pour appliquer les migrations au déploiement).
RUN pnpm prune --prod --ignore-scripts

# ── Étape 2 : image d'exécution ─────────────────────────────────────────────
FROM node:22-bookworm-slim AS runtime
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production

# Le dossier du stockage local doit être accessible en écriture à l'utilisateur
# `node`. En production, préférer STORAGE_DRIVER=s3 : le disque d'un conteneur
# est effacé à chaque déploiement.
RUN mkdir -p /app/storage && chown node:node /app/storage

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json prisma.config.ts ./
COPY --chown=node:node prisma ./prisma

# Jamais en root.
USER node

# La plateforme fournit PORT (3000 par défaut). L'API écoute sur 0.0.0.0.
EXPOSE 3000

# Les migrations ne sont pas appliquées au démarrage : les lancer une fois par
# déploiement, avant de démarrer la nouvelle version, avec
#   npx prisma migrate deploy
CMD ["node", "dist/main.js"]
