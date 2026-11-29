import type { Database } from "bun:sqlite";
import { construireRequeteFts } from "./recherche.ts";

export type Passage = {
	id: number;
	videoId: string;
	titre: string;
	debut: number;
	fin: number;
	url: string;
	texte: string;
};

export type Video = {
	id: string;
	titre: string;
	publie: string;
	duree: number;
	url: string;
	chaine: string;
};

/** Ce dont le serveur MCP a besoin : permet de tester avec une base en mémoire. */
export type Corpus = {
	rechercher(requete: string, limite: number): Passage[];
	video(videoId: string): Video | null;
	passagesVideo(videoId: string, autour?: number): Passage[];
	statistiques(): { videos: number; passages: number };
};

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  titre TEXT NOT NULL,
  publie TEXT NOT NULL DEFAULT '',
  duree INTEGER NOT NULL DEFAULT 0,
  url TEXT NOT NULL,
  chaine TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS passages (
  id INTEGER PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(id),
  debut INTEGER NOT NULL,
  fin INTEGER NOT NULL,
  url TEXT NOT NULL,
  texte TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS passages_par_video ON passages(video_id, debut);
CREATE VIRTUAL TABLE IF NOT EXISTS passages_fts USING fts5(titre, texte, content='', tokenize='porter unicode61');
`;

const PASSAGES_MAX_PAR_VIDEO = 2;

type LignePassage = {
	id: number;
	video_id: string;
	titre: string;
	debut: number;
	fin: number;
	url: string;
	texte: string;
};

function versPassage(ligne: LignePassage): Passage {
	return {
		id: ligne.id,
		videoId: ligne.video_id,
		titre: ligne.titre,
		debut: ligne.debut,
		fin: ligne.fin,
		url: ligne.url,
		texte: ligne.texte,
	};
}

export function ouvrirCorpus(db: Database): Corpus {
	const requeteRecherche = db.query<LignePassage, [string, number]>(`
    SELECT p.id, p.video_id, v.titre, p.debut, p.fin, p.url, p.texte
    FROM passages_fts
    JOIN passages p ON p.id = passages_fts.rowid
    JOIN videos v ON v.id = p.video_id
    WHERE passages_fts MATCH ?1
    ORDER BY bm25(passages_fts, 3.0, 1.0)
    LIMIT ?2`);
	const requeteVideo = db.query<Video, [string]>(
		"SELECT id, titre, publie, duree, url, chaine FROM videos WHERE id = ?1",
	);
	const requetePassagesVideo = db.query<LignePassage, [string]>(`
    SELECT p.id, p.video_id, v.titre, p.debut, p.fin, p.url, p.texte
    FROM passages p JOIN videos v ON v.id = p.video_id
    WHERE p.video_id = ?1 ORDER BY p.debut`);
	const requeteStats = db.query<{ videos: number; passages: number }, []>(
		"SELECT (SELECT COUNT(*) FROM videos) AS videos, (SELECT COUNT(*) FROM passages) AS passages",
	);

	return {
		rechercher(requete, limite) {
			const fts = construireRequeteFts(requete);
			if (!fts) return [];
			// On en prend plus que demandé pour pouvoir varier les vidéos citées.
			const candidats = requeteRecherche.all(fts, limite * 4).map(versPassage);
			const parVideo = new Map<string, number>();
			const retenus: Passage[] = [];
			for (const passage of candidats) {
				const deja = parVideo.get(passage.videoId) ?? 0;
				if (deja >= PASSAGES_MAX_PAR_VIDEO) continue;
				parVideo.set(passage.videoId, deja + 1);
				retenus.push(passage);
				if (retenus.length >= limite) break;
			}
			return retenus;
		},
		video(videoId) {
			return requeteVideo.get(videoId) ?? null;
		},
		passagesVideo(videoId, autour) {
			const tous = requetePassagesVideo.all(videoId).map(versPassage);
			if (autour === undefined) return tous.slice(0, 3);
			const index = tous.findIndex((p) => autour >= p.debut && autour < p.fin);
			const centre =
				index === -1 ? tous.findIndex((p) => p.debut >= autour) : index;
			if (centre === -1) return tous.slice(-2);
			return tous.slice(Math.max(0, centre - 1), centre + 2);
		},
		statistiques() {
			return requeteStats.get() ?? { videos: 0, passages: 0 };
		},
	};
}
