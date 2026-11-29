// Protocole MCP (JSON-RPC 2.0, transport HTTP « streamable » sans état).
// Ce module ne connaît pas HTTP : il reçoit un corps JSON déjà lu et renvoie la réponse.

import {
	CONSIGNES,
	messagePromptCoach,
	NOM_SERVEUR,
	OUTILS,
	PROMPTS,
	TITRE_SERVEUR,
	VERSION_SERVEUR,
} from "./consignes.ts";
import type { Corpus, Passage } from "./corpus.ts";
import { formaterHorodatage } from "./recherche.ts";

const VERSIONS_PROTOCOLE = [
	"2025-11-25",
	"2025-06-18",
	"2025-03-26",
	"2024-11-05",
] as const;
const LONGUEUR_MAX_EXTRAIT = 1500;

type IdRpc = string | number | null;

export type ReponseRpc =
	| { jsonrpc: "2.0"; id: IdRpc; result: unknown }
	| { jsonrpc: "2.0"; id: IdRpc; error: { code: number; message: string } };

class ErreurRpc extends Error {
	constructor(
		readonly code: number,
		message: string,
	) {
		super(message);
	}
}

const ERREUR_REQUETE_INVALIDE = -32600;
const ERREUR_METHODE_INCONNUE = -32601;
const ERREUR_PARAMETRES = -32602;

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
	return (
		typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
	);
}

function estId(valeur: unknown): valeur is IdRpc {
	return (
		typeof valeur === "string" || typeof valeur === "number" || valeur === null
	);
}

function texte(contenu: string, erreur = false) {
	return { content: [{ type: "text", text: contenu }], isError: erreur };
}

function tronquer(contenu: string, max: number): string {
	return contenu.length <= max
		? contenu
		: `${contenu.slice(0, max).trimEnd()}…`;
}

function formaterPassages(passages: Passage[], max: number): string {
	return passages
		.map(
			(p, i) =>
				`### ${i + 1}. ${p.titre} — ${formaterHorodatage(p.debut)}\nLien : ${p.url}\nvideo_id : ${p.videoId} · seconde : ${p.debut}\n\n${tronquer(p.texte, max)}`,
		)
		.join("\n\n");
}

function outilRechercher(corpus: Corpus, args: Record<string, unknown>) {
	const requete = args.requete;
	if (
		typeof requete !== "string" ||
		requete.trim().length < 2 ||
		requete.length > 300
	) {
		throw new ErreurRpc(
			ERREUR_PARAMETRES,
			"« requete » doit être un texte de 2 à 300 caractères.",
		);
	}
	const limiteBrute = args.limite ?? 8;
	if (
		typeof limiteBrute !== "number" ||
		!Number.isInteger(limiteBrute) ||
		limiteBrute < 1 ||
		limiteBrute > 15
	) {
		throw new ErreurRpc(
			ERREUR_PARAMETRES,
			"« limite » doit être un entier entre 1 et 15.",
		);
	}
	const passages = corpus.rechercher(requete, limiteBrute);
	if (passages.length === 0) {
		return texte(
			`Aucun passage trouvé pour « ${requete} ». Essaie d'autres mots-clés en anglais (synonymes, termes plus simples).`,
		);
	}
	return texte(
		`## ${passages.length} passages pour « ${requete} »\n\nCorpus en anglais : traduis les idées en français et cite les liens.\n\n${formaterPassages(passages, LONGUEUR_MAX_EXTRAIT)}`,
	);
}

function outilLireVideo(corpus: Corpus, args: Record<string, unknown>) {
	const videoId = args.video_id;
	if (typeof videoId !== "string" || !/^[\w-]{6,20}$/.test(videoId)) {
		throw new ErreurRpc(
			ERREUR_PARAMETRES,
			"« video_id » doit être un identifiant YouTube valide.",
		);
	}
	const seconde = args.seconde;
	if (
		seconde !== undefined &&
		(typeof seconde !== "number" || !Number.isInteger(seconde) || seconde < 0)
	) {
		throw new ErreurRpc(
			ERREUR_PARAMETRES,
			"« seconde » doit être un entier positif.",
		);
	}
	const video = corpus.video(videoId);
	if (!video)
		return texte(`Vidéo « ${videoId} » introuvable dans le corpus.`, true);
	const passages = corpus.passagesVideo(videoId, seconde);
	const entete = `## ${video.titre}\nPubliée le ${video.publie} · durée ${formaterHorodatage(video.duree)} · ${video.url}`;
	return texte(`${entete}\n\n${formaterPassages(passages, 4000)}`);
}

function appelerOutil(corpus: Corpus, params: unknown) {
	if (!estObjet(params) || typeof params.name !== "string") {
		throw new ErreurRpc(
			ERREUR_PARAMETRES,
			"Paramètres « name » et « arguments » attendus.",
		);
	}
	const args = params.arguments ?? {};
	if (!estObjet(args))
		throw new ErreurRpc(ERREUR_PARAMETRES, "« arguments » doit être un objet.");
	switch (params.name) {
		case "rechercher_hormozi":
			return outilRechercher(corpus, args);
		case "lire_video":
			return outilLireVideo(corpus, args);
		default:
			throw new ErreurRpc(ERREUR_PARAMETRES, `Outil inconnu : ${params.name}`);
	}
}

function obtenirPrompt(params: unknown) {
	if (!estObjet(params) || params.name !== "coach_hormozi") {
		throw new ErreurRpc(ERREUR_PARAMETRES, "Prompt inconnu.");
	}
	const args = estObjet(params.arguments) ? params.arguments : {};
	const question =
		typeof args.question === "string" && args.question.trim()
			? args.question.trim()
			: "(pose ta question)";
	return {
		description: PROMPTS[0].description,
		messages: [
			{
				role: "user",
				content: {
					type: "text",
					text: messagePromptCoach(tronquer(question, 4000)),
				},
			},
		],
	};
}

function initialiser(params: unknown) {
	const demandee = estObjet(params) ? params.protocolVersion : undefined;
	const version =
		VERSIONS_PROTOCOLE.find((v) => v === demandee) ?? VERSIONS_PROTOCOLE[0];
	return {
		protocolVersion: version,
		capabilities: {
			tools: { listChanged: false },
			prompts: { listChanged: false },
		},
		serverInfo: {
			name: NOM_SERVEUR,
			title: TITRE_SERVEUR,
			version: VERSION_SERVEUR,
		},
		instructions: CONSIGNES,
	};
}

function executer(corpus: Corpus, methode: string, params: unknown): unknown {
	switch (methode) {
		case "initialize":
			return initialiser(params);
		case "ping":
			return {};
		case "tools/list":
			return { tools: OUTILS };
		case "tools/call":
			return appelerOutil(corpus, params);
		case "prompts/list":
			return { prompts: PROMPTS };
		case "prompts/get":
			return obtenirPrompt(params);
		case "resources/list":
			return { resources: [] };
		case "resources/templates/list":
			return { resourceTemplates: [] };
		default:
			throw new ErreurRpc(
				ERREUR_METHODE_INCONNUE,
				`Méthode inconnue : ${methode}`,
			);
	}
}

/** Traite un message JSON-RPC. Renvoie null pour une notification (pas de réponse attendue). */
export function traiterMessage(
	corpus: Corpus,
	message: unknown,
): ReponseRpc | null {
	if (
		!estObjet(message) ||
		message.jsonrpc !== "2.0" ||
		typeof message.method !== "string"
	) {
		const id = estObjet(message) && estId(message.id) ? message.id : null;
		return {
			jsonrpc: "2.0",
			id,
			error: {
				code: ERREUR_REQUETE_INVALIDE,
				message: "Requête JSON-RPC invalide.",
			},
		};
	}
	const estNotification = !("id" in message);
	const id = estId(message.id) ? message.id : null;
	try {
		const resultat = executer(corpus, message.method, message.params);
		return estNotification ? null : { jsonrpc: "2.0", id, result: resultat };
	} catch (erreur) {
		if (estNotification) return null;
		if (erreur instanceof ErreurRpc)
			return {
				jsonrpc: "2.0",
				id,
				error: { code: erreur.code, message: erreur.message },
			};
		throw erreur;
	}
}

/** Traite un corps de requête : message seul ou lot (tableau). */
export function traiterCorps(
	corpus: Corpus,
	corps: unknown,
): ReponseRpc | ReponseRpc[] | null {
	if (Array.isArray(corps)) {
		if (corps.length === 0) {
			return {
				jsonrpc: "2.0",
				id: null,
				error: { code: ERREUR_REQUETE_INVALIDE, message: "Lot vide." },
			};
		}
		const reponses = corps
			.map((m) => traiterMessage(corpus, m))
			.filter((r): r is ReponseRpc => r !== null);
		return reponses.length > 0 ? reponses : null;
	}
	return traiterMessage(corpus, corps);
}
