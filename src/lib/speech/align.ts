import { splitSyllables } from '../content/derive/pinyin';

const CJK = /[㐀-鿿]/;
export const OK_MIN = 60;

type AzureGrapheme = { Grapheme: string; AccuracyScore: number };
type AzureWord = {
	Word: string;
	AccuracyScore: number;
	ErrorType: string;
	Syllables?: AzureGrapheme[];
};
export type Azure = {
	RecognitionStatus: string;
	NBest?: { PronScore: number; Words: AzureWord[] }[];
};
export type ScoredSyllable = { hanzi: string; syl: string; ok: boolean };
export type Score = { syllables: ScoredSyllable[]; score: number };

export const referenceHanzi = (hanzi: string) => [...hanzi].filter((c) => CJK.test(c));

const heardGraphemes = (words: AzureWord[]) =>
	words
		.filter((w) => w.ErrorType !== 'Insertion')
		.flatMap((w) =>
			(
				w.Syllables ?? [...w.Word].map((g) => ({ Grapheme: g, AccuracyScore: w.AccuracyScore }))
			).map((p) => ({ g: p.Grapheme, s: w.ErrorType === 'Omission' ? 0 : p.AccuracyScore }))
		);

export function alignScore(azure: Azure, hanzi: string, pinyin: string): Score | null {
	const chars = referenceHanzi(hanzi);
	const { clauses, aligned } = splitSyllables(pinyin, chars.length);
	const best = azure.NBest?.[0];
	if (!chars.length || !aligned || !best) return null;
	const heard = heardGraphemes(best.Words);
	let next = 0;
	const ok = chars.map((c) => {
		const k = heard.findIndex((h, i) => i >= next && h.g === c);
		if (k < 0) return false;
		next = k + 1;
		return heard[k].s >= OK_MIN;
	});
	const syls = clauses.flat();
	return {
		syllables: syls.map((s, i) => {
			const end = syls[i + 1]?.charIndex ?? chars.length;
			return {
				hanzi: chars.slice(s.charIndex, end).join(''),
				syl: s.syl,
				ok: ok.slice(s.charIndex, end).every(Boolean)
			};
		}),
		score: Math.round(best.PronScore)
	};
}
