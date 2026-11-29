import { Database } from "bun:sqlite";
import { beforeAll, describe, expect, it } from "bun:test";
import { type Corpus, ouvrirCorpus, SCHEMA } from "../src/corpus.ts";
import { type ReponseRpc, traiterCorps, traiterMessage } from "../src/mcp.ts";

let corpus: Corpus;

beforeAll(() => {
	const db = new Database(":memory:");
	db.exec(SCHEMA);
	const videos = [
		["vid_offers1", "How To Make An Offer Nobody Can Refuse"],
		["vid_hiring1", "Who To Hire First"],
	] as const;
	for (const [id, titre] of videos) {
		db.query(
			"INSERT INTO videos (id, titre, publie, duree, url, chaine) VALUES (?, ?, '2026-01-01', 600, ?, 'MoreMozi')",
		).run(id, titre, `https://www.youtube.com/watch?v=${id}`);
	}
	const passages = [
		[
			"vid_offers1",
			0,
			"The value equation: dream outcome times perceived likelihood, divided by time delay and effort.",
		],
		[
			"vid_offers1",
			90,
			"Add a guarantee so the customer feels stupid saying no to your offer.",
		],
		["vid_offers1", 180, "Price is a function of value, not of your hours."],
		[
			"vid_hiring1",
			0,
			"Your first hire should take the task you hate the most and that you do every week.",
		],
	] as const;
	for (const [videoId, debut, texte] of passages) {
		const ligne = db
			.query(
				"INSERT INTO passages (video_id, debut, fin, url, texte) VALUES (?, ?, ?, ?, ?) RETURNING id",
			)
			.get(
				videoId,
				debut,
				debut + 90,
				`https://www.youtube.com/watch?v=${videoId}&t=${debut}s`,
				texte,
			) as { id: number };
		const titre = videos.find(([id]) => id === videoId)?.[1] ?? "";
		db.query(
			"INSERT INTO passages_fts (rowid, titre, texte) VALUES (?, ?, ?)",
		).run(ligne.id, titre, texte);
	}
	corpus = ouvrirCorpus(db);
});

function appel(
	method: string,
	params?: unknown,
	id: number | string = 1,
): ReponseRpc {
	const reponse = traiterMessage(corpus, {
		jsonrpc: "2.0",
		id,
		method,
		params,
	});
	if (!reponse) throw new Error("réponse attendue");
	return reponse;
}

function resultat(reponse: ReponseRpc): Record<string, unknown> {
	if (!("result" in reponse))
		throw new Error(`erreur inattendue : ${JSON.stringify(reponse)}`);
	return reponse.result as Record<string, unknown>;
}

function texteOutil(reponse: ReponseRpc): string {
	const r = resultat(reponse) as { content: { text: string }[] };
	return r.content.map((c) => c.text).join("\n");
}

describe("initialisation MCP", () => {
	it("renvoie la version demandée et les consignes en français", () => {
		const r = resultat(
			appel("initialize", {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "test" },
			}),
		);
		expect([
			r.protocolVersion,
			String(r.instructions).includes("Réponds toujours en français"),
		]).toEqual(["2025-06-18", true]);
	});

	it("propose la version la plus récente si celle du client est inconnue", () => {
		expect(
			resultat(appel("initialize", { protocolVersion: "1999-01-01" }))
				.protocolVersion,
		).toBe("2025-11-25");
	});

	it("ne répond pas aux notifications", () => {
		expect(
			traiterMessage(corpus, {
				jsonrpc: "2.0",
				method: "notifications/initialized",
			}),
		).toBeNull();
	});
});

describe("outils", () => {
	it("liste les deux outils", () => {
		const outils = resultat(appel("tools/list")).tools as { name: string }[];
		expect(outils.map((o) => o.name)).toEqual([
			"rechercher_hormozi",
			"lire_video",
		]);
	});

	it("trouve les passages pertinents avec le lien horodaté", () => {
		const texte = texteOutil(
			appel("tools/call", {
				name: "rechercher_hormozi",
				arguments: { requete: "offer guarantee" },
			}),
		);
		expect(texte).toContain(
			"https://www.youtube.com/watch?v=vid_offers1&t=90s",
		);
	});

	it("limite à deux passages par vidéo pour varier les sources", () => {
		const texte = texteOutil(
			appel("tools/call", {
				name: "rechercher_hormozi",
				arguments: { requete: "offer value price guarantee", limite: 10 },
			}),
		);
		expect(texte.match(/video_id : vid_offers1/g)?.length).toBe(2);
	});

	it("explique quoi faire quand rien n'est trouvé", () => {
		const texte = texteOutil(
			appel("tools/call", {
				name: "rechercher_hormozi",
				arguments: { requete: "blockchain zebra" },
			}),
		);
		expect(texte).toContain("Aucun passage trouvé");
	});

	it("refuse une limite hors bornes", () => {
		const r = appel("tools/call", {
			name: "rechercher_hormozi",
			arguments: { requete: "offer", limite: 99 },
		});
		expect("error" in r && r.error.code).toBe(-32602);
	});

	it("lit le contexte autour d'une seconde donnée", () => {
		const texte = texteOutil(
			appel("tools/call", {
				name: "lire_video",
				arguments: { video_id: "vid_offers1", seconde: 100 },
			}),
		);
		expect(texte).toContain("Add a guarantee");
	});

	it("signale une vidéo inconnue sans planter", () => {
		const r = resultat(
			appel("tools/call", {
				name: "lire_video",
				arguments: { video_id: "inconnue00" },
			}),
		);
		expect(r.isError).toBe(true);
	});
});

describe("protocole", () => {
	it("renvoie une erreur pour une méthode inconnue", () => {
		const r = appel("sampling/createMessage");
		expect("error" in r && r.error.code).toBe(-32601);
	});

	it("traite un lot de messages en ignorant les notifications", () => {
		const reponses = traiterCorps(corpus, [
			{ jsonrpc: "2.0", id: 1, method: "ping" },
			{ jsonrpc: "2.0", method: "notifications/initialized" },
			{ jsonrpc: "2.0", id: 2, method: "tools/list" },
		]);
		expect(Array.isArray(reponses) && reponses.map((r) => r.id)).toEqual([
			1, 2,
		]);
	});

	it("rejette un message mal formé", () => {
		const r = traiterMessage(corpus, { id: 3, method: 42 });
		expect(r && "error" in r && r.error.code).toBe(-32600);
	});

	it("fournit le prompt coach avec la question", () => {
		const r = resultat(
			appel("prompts/get", {
				name: "coach_hormozi",
				arguments: { question: "Je stagne à 10 k€ par mois" },
			}),
		);
		expect(JSON.stringify(r.messages)).toContain("Je stagne à 10 k€ par mois");
	});
});
