// Mode local (transport stdio) : Claude Code ou Claude Desktop lance ce fichier
// directement sur l'ordinateur de l'utilisateur. Aucun hébergement nécessaire.
// Messages JSON-RPC, un par ligne, sur l'entrée et la sortie standard.
// Tout ce qui n'est pas une réponse MCP part sur la sortie d'erreur.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ouvrirCorpus } from "./corpus.ts";
import { traiterCorps } from "./mcp.ts";

// Chemin résolu depuis ce fichier : le client peut lancer le serveur depuis n'importe quel dossier.
const CHEMIN_BASE =
	process.env.CHEMIN_BASE ?? join(import.meta.dir, "..", "data", "hormozi.db");

if (!existsSync(CHEMIN_BASE)) {
	console.error(
		`Base introuvable : ${CHEMIN_BASE}. Lance « bun run installer » dans le dossier du projet.`,
	);
	process.exit(1);
}

const corpus = ouvrirCorpus(new Database(CHEMIN_BASE, { readonly: true }));

function repondre(message: unknown): void {
	process.stdout.write(`${JSON.stringify(message)}\n`);
}

function traiterLigne(ligne: string): void {
	let message: unknown;
	try {
		message = JSON.parse(ligne);
	} catch {
		repondre({
			jsonrpc: "2.0",
			id: null,
			error: { code: -32700, message: "JSON invalide." },
		});
		return;
	}
	try {
		const reponse = traiterCorps(corpus, message);
		if (reponse !== null) repondre(reponse);
	} catch (erreur) {
		console.error("Erreur interne MCP", erreur);
		repondre({
			jsonrpc: "2.0",
			id: null,
			error: { code: -32603, message: "Erreur interne." },
		});
	}
}

const decodeur = new TextDecoder();
let tampon = "";
for await (const morceau of Bun.stdin.stream()) {
	tampon += decodeur.decode(morceau, { stream: true });
	for (;;) {
		const fin = tampon.indexOf("\n");
		if (fin === -1) break;
		const ligne = tampon.slice(0, fin).trim();
		tampon = tampon.slice(fin + 1);
		if (ligne) traiterLigne(ligne);
	}
}
