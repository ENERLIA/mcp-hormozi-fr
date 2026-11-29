# MCP Hormozi en français

Serveur MCP non officiel qui permet à Claude (ou ChatGPT) de répondre à tes questions business
**en français**, dans le style d'Alex Hormozi, en s'appuyant sur **9 330 passages transcrits de
2 039 vidéos** de sa chaîne MoreMozi. Chaque réponse cite les vidéos, avec un lien à la seconde près.

> Projet non officiel, non affilié à Alex Hormozi ni à Acquisition.com. Voir [NOTICE.md](NOTICE.md).

## Comment ça marche

- Le corpus (en anglais) est indexé dans une base SQLite avec recherche plein texte (FTS5).
- Le serveur expose deux outils MCP en lecture seule :
  - `rechercher_hormozi` : trouve les passages les plus pertinents (mots-clés en anglais, que Claude traduit lui-même) ;
  - `lire_video` : lit le contexte autour d'un moment précis d'une vidéo.
- Les consignes du serveur demandent au modèle de répondre en français, de traduire les citations,
  de ne rien inventer et de finir par les sources.
- Un prompt `coach_hormozi` est aussi proposé aux clients qui affichent les prompts.

## Se connecter depuis Claude

1. Claude → **Paramètres** → **Connecteurs** → **Ajouter un connecteur personnalisé**.
2. Nom : `Hormozi`. URL : `https://<domaine-du-serveur>/mcp`.
3. Aucune authentification : le serveur est public et en lecture seule.
4. Dans une conversation, active le connecteur et pose ta question en français.

## Développement local

```bash
bun install
bun run corpus:telecharger   # télécharge le corpus figé (≈ 17 Mo)
bun run corpus:construire    # construit data/hormozi.db
bun run dev                  # http://localhost:3000/mcp
```

Vérifications : `bun test`, `bun run lint`, `bun run typecheck`.

Tester avec le client officiel :

```bash
bunx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp --transport http --method tools/list
```

## Déploiement (VPS / Dokploy)

L'image Docker télécharge le corpus et construit la base au moment du build : aucune donnée à
fournir, aucune variable obligatoire.

| Variable                  | Défaut                 | Rôle                  |
| ------------------------- | ---------------------- | --------------------- |
| `PORT`                    | `3000`                 | Port HTTP             |
| `CHEMIN_BASE`             | `/app/data/hormozi.db` | Base SQLite           |
| `REQUETES_MAX_PAR_MINUTE` | `120`                  | Limite par adresse IP |

Routes : `POST /mcp` (MCP, transport HTTP sans état), `GET /sante` (état et statistiques).
