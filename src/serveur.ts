import { Database } from "bun:sqlite";
import { NOM_SERVEUR, VERSION_SERVEUR } from "./consignes.ts";
import { ouvrirCorpus } from "./corpus.ts";
import { traiterCorps } from "./mcp.ts";

const PORT = Number(process.env.PORT ?? 3000);
const CHEMIN_BASE = process.env.CHEMIN_BASE ?? "data/hormozi.db";
const TAILLE_MAX_CORPS = 64 * 1024;
const REQUETES_MAX_PAR_MINUTE = Number(
	process.env.REQUETES_MAX_PAR_MINUTE ?? 120,
);

const db = new Database(CHEMIN_BASE, { readonly: true });
const corpus = ouvrirCorpus(db);
const stats = corpus.statistiques();
if (stats.passages === 0)
	throw new Error(
		`Base vide : ${CHEMIN_BASE}. Lance « bun run corpus:construire ».`,
	);

// Limite simple par adresse IP, fenêtre glissante d'une minute (serveur public en lecture seule).
const compteurs = new Map<string, { debut: number; nombre: number }>();
function autorise(ip: string): boolean {
	const maintenant = Date.now();
	const c = compteurs.get(ip);
	if (!c || maintenant - c.debut > 60_000) {
		compteurs.set(ip, { debut: maintenant, nombre: 1 });
		if (compteurs.size > 10_000) compteurs.clear();
		return true;
	}
	c.nombre += 1;
	return c.nombre <= REQUETES_MAX_PAR_MINUTE;
}

const ENTETES_COMMUNS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
	"Access-Control-Allow-Headers":
		"Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
	"X-Content-Type-Options": "nosniff",
};

function json(corps: unknown, statut = 200): Response {
	return new Response(JSON.stringify(corps), {
		status: statut,
		headers: {
			...ENTETES_COMMUNS,
			"Content-Type": "application/json; charset=utf-8",
		},
	});
}

async function routeMcp(requete: Request, ip: string): Promise<Response> {
	if (requete.method === "GET" || requete.method === "DELETE") {
		return new Response("Ce serveur MCP est sans état : utilise POST.", {
			status: 405,
			headers: { ...ENTETES_COMMUNS, Allow: "POST" },
		});
	}
	if (requete.method !== "POST")
		return new Response(null, { status: 405, headers: ENTETES_COMMUNS });
	if (!autorise(ip))
		return json(
			{
				jsonrpc: "2.0",
				id: null,
				error: {
					code: -32000,
					message: "Trop de requêtes, réessaie dans une minute.",
				},
			},
			429,
		);

	const longueur = Number(requete.headers.get("content-length") ?? 0);
	if (longueur > TAILLE_MAX_CORPS)
		return json(
			{
				jsonrpc: "2.0",
				id: null,
				error: { code: -32600, message: "Requête trop volumineuse." },
			},
			413,
		);
	const brut = await requete.text();
	if (brut.length > TAILLE_MAX_CORPS)
		return json(
			{
				jsonrpc: "2.0",
				id: null,
				error: { code: -32600, message: "Requête trop volumineuse." },
			},
			413,
		);

	let corps: unknown;
	try {
		corps = JSON.parse(brut);
	} catch {
		return json(
			{
				jsonrpc: "2.0",
				id: null,
				error: { code: -32700, message: "JSON invalide." },
			},
			400,
		);
	}
	try {
		const reponse = traiterCorps(corpus, corps);
		if (reponse === null)
			return new Response(null, { status: 202, headers: ENTETES_COMMUNS });
		return json(reponse);
	} catch (erreur) {
		console.error("Erreur interne MCP", erreur);
		return json(
			{
				jsonrpc: "2.0",
				id: null,
				error: { code: -32603, message: "Erreur interne." },
			},
			500,
		);
	}
}

const serveur = Bun.serve({
	port: PORT,
	async fetch(requete, srv) {
		const url = new URL(requete.url);
		const ip =
			requete.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
			srv.requestIP(requete)?.address ??
			"inconnu";
		if (requete.method === "OPTIONS")
			return new Response(null, { status: 204, headers: ENTETES_COMMUNS });
		if (url.pathname === "/mcp") return routeMcp(requete, ip);
		if (url.pathname === "/" || url.pathname === "/sante") {
			return json({
				serveur: NOM_SERVEUR,
				version: VERSION_SERVEUR,
				mcp: `${url.origin}/mcp`,
				...stats,
			});
		}
		return json({ erreur: "Introuvable" }, 404);
	},
});

console.log(
	`${NOM_SERVEUR} prêt sur http://localhost:${serveur.port}/mcp (${stats.videos} vidéos, ${stats.passages} passages)`,
);
