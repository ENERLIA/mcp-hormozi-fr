import { describe, expect, it } from "bun:test";
import { lireEnTete, nettoyerCorps } from "../scripts/construire-corpus.ts";
import {
	construireRequeteFts,
	extraireMots,
	formaterHorodatage,
} from "../src/recherche.ts";

describe("construireRequeteFts", () => {
	it("met chaque mot entre guillemets et les combine en OU", () => {
		expect(construireRequeteFts("raise prices premium")).toBe(
			'"raise" OR "prices" OR "premium"',
		);
	});

	it("neutralise la syntaxe FTS5 et la ponctuation", () => {
		expect(construireRequeteFts('pricing" OR NEAR(x) *')).toBe(
			'"pricing" OR "near"',
		);
	});

	it("retire les mots vides anglais et français", () => {
		expect(extraireMots("How do I fix my offer pour mon offre")).toEqual([
			"fix",
			"offer",
			"offre",
		]);
	});

	it("renvoie null quand il ne reste aucun mot utile", () => {
		expect(construireRequeteFts("how to ? !")).toBeNull();
	});

	it("garde les montants sans le symbole", () => {
		expect(extraireMots("$100M offers")).toEqual(["100m", "offers"]);
	});
});

describe("formaterHorodatage", () => {
	it("formate en MM:SS puis en H:MM:SS", () => {
		expect([formaterHorodatage(95), formaterHorodatage(3725)]).toEqual([
			"01:35",
			"1:02:05",
		]);
	});
});

describe("lecture des passages du corpus", () => {
	it("lit l'en-tête et nettoie le titre et la ligne source", () => {
		const fichier = `---\nepisode_id: "abc123xyz"\ntitle: "Pricing \\"101\\""\nstart_seconds: 90\n---\n\n# Pricing — 01:30\n\nRaise your prices.\n\nSource: [Pricing at 01:30](https://youtu.be)\n`;
		const { entete, corps } = lireEnTete(fichier);
		expect([
			entete.episode_id,
			entete.title,
			entete.start_seconds,
			nettoyerCorps(corps),
		]).toEqual(["abc123xyz", 'Pricing "101"', "90", "Raise your prices."]);
	});
});
