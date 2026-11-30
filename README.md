# MCP Hormozi en français

Un serveur MCP qui donne à Claude la mémoire d'Alex Hormozi : **9 330 passages transcrits de
2 039 vidéos** de sa chaîne MoreMozi. Tu poses ta question business en français, Claude cherche
ce qu'Hormozi en a dit, te répond **en français, dans son style**, et cite les vidéos avec un lien
à la seconde près.

> Projet non officiel, non affilié à Alex Hormozi ni à Acquisition.com. Voir [NOTICE.md](NOTICE.md).

## Installation en 2 minutes : demande-le à Claude

Si tu as **Claude Code**, colle-lui simplement ce message :

```text
Installe ce serveur MCP sur mon ordinateur : https://github.com/ENERLIA/mcp-hormozi-fr
Suis la section « Installation à la main » du README, puis vérifie que le serveur « hormozi » apparaît dans /mcp.
```

C'est tout. Ensuite, pose une question comme « Comment je rends mon offre irrésistible ? ».

## Installation à la main

Il te faut [Bun](https://bun.sh), `git` et `curl`.

```bash
git clone https://github.com/ENERLIA/mcp-hormozi-fr.git
cd mcp-hormozi-fr
bun run installer
```

`bun run installer` télécharge les transcriptions (environ 17 Mo) et construit la base de
recherche dans `data/hormozi.db`. Aucune clé, aucun compte, aucun service payant.

### Dans Claude Code

```bash
claude mcp add --scope user hormozi -- bun "$PWD/src/stdio.ts"
```

### Dans Claude Desktop

Ouvre **Paramètres › Développeur › Modifier la configuration**, puis ajoute dans
`claude_desktop_config.json` (remplace les deux chemins par les tiens ; `which bun` donne celui de Bun) :

```json
{
	"mcpServers": {
		"hormozi": {
			"command": "/chemin/vers/bun",
			"args": ["/chemin/vers/mcp-hormozi-fr/src/stdio.ts"]
		}
	}
}
```

Redémarre Claude Desktop.

## L'héberger en ligne (optionnel)

Pour l'utiliser sur claude.ai ou sur mobile, héberge le serveur HTTP où tu veux (VPS, Docker,
Railway, Render…), puis ajoute-le dans Claude : **Paramètres › Connecteurs › Ajouter un connecteur
personnalisé**, avec l'URL `https://<ton-domaine>/mcp`.

```bash
docker build -t mcp-hormozi-fr .
docker run -p 3000:3000 mcp-hormozi-fr
```

Ou sans Docker : `bun run installer` puis `bun run start`.

| Variable                  | Défaut            | Rôle                  |
| ------------------------- | ----------------- | --------------------- |
| `PORT`                    | `3000`            | Port HTTP             |
| `CHEMIN_BASE`             | `data/hormozi.db` | Base de recherche     |
| `REQUETES_MAX_PAR_MINUTE` | `120`             | Limite par adresse IP |

Routes : `POST /mcp` (MCP, transport HTTP sans état), `GET /sante` (état et statistiques).

## Comment ça marche

- Les transcriptions (en anglais) sont indexées dans une base SQLite avec recherche plein texte.
- Deux outils MCP, en lecture seule :
  - `rechercher_hormozi` : trouve les passages les plus pertinents ;
  - `lire_video` : lit le contexte autour d'un moment précis d'une vidéo.
- Les consignes du serveur demandent à Claude de répondre en français, de traduire fidèlement,
  de ne jamais inventer de citation et de finir par les sources.
- Un prompt `coach_hormozi` est proposé dans les clients qui affichent les prompts.

## Développement

```bash
bun install
bun test
bun run lint
bun run typecheck
```

## Licence

Code sous licence [MIT](LICENSE). Les transcriptions ne sont pas incluses dans ce dépôt et restent
soumises aux conditions de leur source : voir [NOTICE.md](NOTICE.md).
