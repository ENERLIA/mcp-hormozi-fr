# Étape 1 : télécharger le corpus figé et construire la base de recherche.
FROM oven/bun:1.3 AS construction
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json bun.lock tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
ARG CORPUS_VERSION=c3380be116ee134c029038d7a785a1e34f5d07a7
RUN CORPUS_VERSION=$CORPUS_VERSION sh scripts/telecharger-corpus.sh corpus-source \
 && bun scripts/construire-corpus.ts corpus-source data/hormozi.db \
 && rm -rf corpus-source

# Étape 2 : image d'exécution minimale (aucune dépendance npm nécessaire).
FROM oven/bun:1.3-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 CHEMIN_BASE=/app/data/hormozi.db
COPY --from=construction /app/data ./data
COPY src ./src
COPY package.json ./
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD bun -e "fetch('http://localhost:3000/sante').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "src/serveur.ts"]
