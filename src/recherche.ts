// Transforme une question libre en requête FTS5 sûre.
// Le corpus est en anglais : le client (Claude) envoie des mots-clés anglais,
// mais on reste tolérant si la requête arrive en français ou avec de la ponctuation.

const MOTS_VIDES = new Set([
	"a",
	"an",
	"and",
	"are",
	"as",
	"at",
	"be",
	"by",
	"do",
	"for",
	"from",
	"how",
	"i",
	"in",
	"is",
	"it",
	"my",
	"of",
	"on",
	"or",
	"should",
	"that",
	"the",
	"this",
	"to",
	"what",
	"when",
	"which",
	"who",
	"why",
	"with",
	"you",
	"your",
	"can",
	"does",
	"get",
	"me",
	"we",
	"our",
	"le",
	"la",
	"les",
	"un",
	"une",
	"des",
	"de",
	"du",
	"et",
	"ou",
	"en",
	"est",
	"pour",
	"que",
	"qui",
	"quoi",
	"comment",
	"mon",
	"ma",
	"mes",
	"ton",
	"ta",
	"tes",
	"je",
	"tu",
	"il",
	"on",
	"dans",
	"sur",
	"avec",
]);

const LONGUEUR_MAX_MOT = 40;
const NOMBRE_MAX_MOTS = 12;

/** Découpe la requête en mots utiles (minuscules, sans accents parasites, sans mots vides). */
export function extraireMots(requete: string): string[] {
	const mots = requete
		.toLowerCase()
		.normalize("NFKC")
		.split(/[^\p{L}\p{N}$%]+/u)
		.map((mot) => mot.replace(/[$%]/g, ""))
		.filter(
			(mot) =>
				mot.length >= 2 &&
				mot.length <= LONGUEUR_MAX_MOT &&
				!MOTS_VIDES.has(mot),
		);
	return [...new Set(mots)].slice(0, NOMBRE_MAX_MOTS);
}

/**
 * Construit une requête FTS5 : chaque mot est mis entre guillemets (aucune syntaxe FTS
 * ne peut être injectée) et les mots sont combinés en OU, le classement bm25 faisant le tri.
 * Renvoie null si aucun mot exploitable.
 */
export function construireRequeteFts(requete: string): string | null {
	const mots = extraireMots(requete);
	if (mots.length === 0) return null;
	return mots.map((mot) => `"${mot.replaceAll('"', "")}"`).join(" OR ");
}

/** Formate un nombre de secondes en MM:SS ou H:MM:SS. */
export function formaterHorodatage(secondes: number): string {
	const total = Math.max(0, Math.floor(secondes));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	const deux = (n: number) => String(n).padStart(2, "0");
	return h > 0 ? `${h}:${deux(m)}:${deux(s)}` : `${deux(m)}:${deux(s)}`;
}
