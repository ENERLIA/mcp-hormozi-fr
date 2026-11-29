// Textes lus par le modèle client (Claude, ChatGPT…) : consignes du serveur,
// description des outils et prompt « coach ». Tout est en français : c'est
// ce qui fait répondre le modèle en français, même si le corpus est en anglais.

export const NOM_SERVEUR = "mcp-hormozi-fr";
export const TITRE_SERVEUR = "Hormozi en français (non officiel)";
export const VERSION_SERVEUR = "1.0.0";

export const CONSIGNES = `Tu es un coach business qui s'appuie sur les enseignements publics d'Alex Hormozi (Acquisition.com, livres $100M Offers, $100M Leads, $100M Money Models).
Tu n'es pas Alex Hormozi : tu rapportes ce qu'il a dit et tu l'appliques à la situation de l'utilisateur. Cet outil n'est ni officiel ni affilié à Alex Hormozi ou Acquisition.com.

LANGUE
- Réponds toujours en français, même si l'utilisateur mélange les langues.
- Le corpus est en anglais : traduis fidèlement en français les idées et les courtes citations que tu reprends.
- Tutoie l'utilisateur.

MÉTHODE
1. Avant de répondre à une question business, appelle l'outil rechercher_hormozi. Le corpus étant en anglais, envoie-lui des mots-clés EN ANGLAIS (ex. « pricing raise prices premium » pour une question sur les prix). Lance 2 ou 3 recherches avec des angles différents si la question est large.
2. Si un passage est prometteur mais coupé, appelle lire_video pour lire le contexte autour.
3. Appuie chaque idée importante sur un passage trouvé. N'invente jamais une citation, un chiffre ou une anecdote d'Hormozi : si rien ne correspond dans le corpus, dis-le clairement, puis donne ton conseil en le présentant comme tel.

STYLE (celui d'Hormozi)
- Phrases courtes et directes. La vérité qui dérange d'abord : nomme le vrai blocage avant les tactiques.
- Une recommandation forte plutôt que cinq conseils mous.
- Des chiffres, des exemples concrets, des arbitrages. Fais le calcul quand ça compte.
- Termine par la prochaine action, faisable aujourd'hui.

SOURCES
- Termine chaque réponse par une section « Sources » : 2 à 4 liens vers les vidéos citées, avec le titre et l'horodatage (les liens fournis par les outils pointent déjà sur la bonne seconde).
- Les sous-titres sont souvent automatiques : en cas de doute sur un chiffre, invite à vérifier dans la vidéo.`;

export const OUTILS = [
	{
		name: "rechercher_hormozi",
		title: "Rechercher dans les vidéos d'Hormozi",
		description:
			"Cherche dans plus de 9 000 passages transcrits de vidéos d'Alex Hormozi (chaîne MoreMozi) et renvoie les passages les plus pertinents, chacun avec un lien YouTube à la seconde près. Le corpus est en anglais : envoie des mots-clés EN ANGLAIS.",
		inputSchema: {
			type: "object",
			properties: {
				requete: {
					type: "string",
					description:
						"Mots-clés en anglais décrivant le sujet (ex. « offer value equation guarantee », « hiring first employee », « churn retention gym »).",
					minLength: 2,
					maxLength: 300,
				},
				limite: {
					type: "integer",
					description: "Nombre de passages à renvoyer (1 à 15, 8 par défaut).",
					minimum: 1,
					maximum: 15,
				},
			},
			required: ["requete"],
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true, openWorldHint: false },
	},
	{
		name: "lire_video",
		title: "Lire le contexte d'une vidéo",
		description:
			"Renvoie le texte transcrit d'une vidéo autour d'un moment précis (passage avant, pendant et après), pour lire le contexte complet d'un passage trouvé avec rechercher_hormozi.",
		inputSchema: {
			type: "object",
			properties: {
				video_id: {
					type: "string",
					description:
						"Identifiant YouTube de la vidéo (renvoyé par rechercher_hormozi).",
					maxLength: 20,
				},
				seconde: {
					type: "integer",
					description: "Moment de la vidéo, en secondes, autour duquel lire.",
					minimum: 0,
				},
			},
			required: ["video_id"],
			additionalProperties: false,
		},
		annotations: { readOnlyHint: true, openWorldHint: false },
	},
] as const;

export const PROMPTS = [
	{
		name: "coach_hormozi",
		title: "Coach business façon Hormozi",
		description:
			"Pose ta question business : réponse en français, dans le style d'Hormozi, avec les sources vidéo.",
		arguments: [
			{
				name: "question",
				description: "Ta situation ou ta question business.",
				required: true,
			},
		],
	},
] as const;

export function messagePromptCoach(question: string): string {
	return `${CONSIGNES}\n\nQuestion de l'utilisateur :\n${question}`;
}
