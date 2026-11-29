// Construit la base SQLite (recherche plein texte FTS5) à partir des passages Markdown
// du corpus : corpus-source/segments/<video>/<debut>.md, avec un en-tête YAML simple.
// Usage : bun scripts/construire-corpus.ts [dossier-corpus] [base-sortie]

import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { Glob } from "bun";
import { SCHEMA } from "../src/corpus.ts";

const dossier = process.argv[2] ?? "corpus-source";
const sortie = process.argv[3] ?? "data/hormozi.db";

type EnTete = Record<string, string>;

export function lireEnTete(contenu: string): { entete: EnTete; corps: string } {
	const correspondance = /^---\n([\s\S]*?)\n---\n/.exec(contenu);
	if (!correspondance?.[1]) return { entete: {}, corps: contenu };
	const entete: EnTete = {};
	for (const ligne of correspondance[1].split("\n")) {
		const separateur = ligne.indexOf(":");
		if (separateur === -1) continue;
		const cle = ligne.slice(0, separateur).trim();
		const valeur = ligne
			.slice(separateur + 1)
			.trim()
			.replace(/^"(.*)"$/, "$1")
			.replace(/\\"/g, '"');
		entete[cle] = valeur;
	}
	return { entete, corps: contenu.slice(correspondance[0].length) };
}

/** Retire le titre « # Titre — MM:SS » et la ligne « Source: … » finale. */
export function nettoyerCorps(corps: string): string {
	const sansSource = corps.split(/\n\nSource:/)[0] ?? corps;
	return sansSource
		.trimStart()
		.replace(/^# .*\n+/, "")
		.trim();
}

function construire() {
	const fichiers = [
		...new Glob("segments/**/*.md").scanSync({ cwd: dossier, absolute: true }),
	].sort();
	if (fichiers.length === 0)
		throw new Error(
			`Aucun passage trouvé dans ${dossier}/segments. Lance d'abord « bun run corpus:telecharger ».`,
		);

	mkdirSync(dirname(sortie), { recursive: true });
	rmSync(sortie, { force: true });
	const db = new Database(sortie, { create: true });
	db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;");
	db.exec(SCHEMA);

	const insererVideo = db.query(
		"INSERT OR IGNORE INTO videos (id, titre, publie, duree, url, chaine) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
	);
	const insererPassage = db.query(
		"INSERT INTO passages (video_id, debut, fin, url, texte) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id",
	);
	const insererFts = db.query(
		"INSERT INTO passages_fts (rowid, titre, texte) VALUES (?1, ?2, ?3)",
	);

	let ignores = 0;
	// Les transactions bun:sqlite sont synchrones : lecture des fichiers en synchrone.
	const tout = db.transaction(() => {
		for (const fichier of fichiers) {
			const { entete, corps } = lireEnTete(readFileSync(fichier, "utf8"));
			const texte = nettoyerCorps(corps);
			const videoId = entete.episode_id;
			const titre = entete.title;
			if (!videoId || !titre || !entete.timestamp_url || !texte) {
				ignores += 1;
				continue;
			}
			insererVideo.run(
				videoId,
				titre,
				entete.published ?? "",
				Number(entete.duration_seconds ?? 0),
				entete.episode_url ?? `https://www.youtube.com/watch?v=${videoId}`,
				entete.channel ?? "",
			);
			const ligne = insererPassage.get(
				videoId,
				Number(entete.start_seconds ?? 0),
				Number(entete.end_seconds ?? 0),
				entete.timestamp_url,
				texte,
			) as { id: number };
			insererFts.run(ligne.id, titre, texte);
		}
	});
	tout();
	db.exec("INSERT INTO passages_fts(passages_fts) VALUES('optimize'); VACUUM;");
	const stats = db
		.query<{ v: number; p: number }, []>(
			"SELECT (SELECT COUNT(*) FROM videos) v, (SELECT COUNT(*) FROM passages) p",
		)
		.get();
	db.close();
	console.log(
		`Base ${sortie} : ${stats?.v} vidéos, ${stats?.p} passages (${ignores} fichiers ignorés).`,
	);
}

if (import.meta.main) construire();
