import { splitSyllables } from '../content/derive/pinyin';
import { pitchFrames, type Span } from './pitch';
import { classify, expectedTone, toneMatch, voicedMedian, type HeardTone } from './tone';
import type { Pcm } from './wav-read';

const CJK = /[㐀-鿿]/;
export const OK_MIN = 60;

type AzureGrapheme = {
	Grapheme: string;
	AccuracyScore: number;
	Offset?: number;
	Duration?: number;
};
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
export type SyllableTone = {
	expected: HeardTone;
	heard: HeardTone | null;
	match: boolean | null;
};
export type ScoredSyllable = { hanzi: string; syl: string; ok: boolean; tone: SyllableTone };
export type Score = { syllables: ScoredSyllable[]; score: number };

export const referenceHanzi = (hanzi: string) => [...hanzi].filter((c) => CJK.test(c));

const heardGraphemes = (words: AzureWord[]) =>
	words
		.filter((w) => w.ErrorType !== 'Insertion')
		.flatMap((w) =>
			(
				w.Syllables ?? [...w.Word].map((g) => ({ Grapheme: g, AccuracyScore: w.AccuracyScore }))
			).map((p: AzureGrapheme) => ({
				g: p.Grapheme,
				s: w.ErrorType === 'Omission' ? 0 : p.AccuracyScore,
				span:
					w.ErrorType !== 'Omission' && p.Offset !== undefined && p.Duration !== undefined
						? { from: p.Offset, to: p.Offset + p.Duration }
						: null
			}))
		);

const TICKS_PER_S = 1e7;

function syllableSpan(spans: (Span | null)[]): Span | null {
	if (!spans.length || spans.some((s) => !s)) return null;
	return {
		from: Math.min(...spans.map((s) => s!.from)),
		to: Math.max(...spans.map((s) => s!.to))
	};
}

function heardTones(pcm: Pcm | null, spans: (Span | null)[]) {
	if (!pcm) return spans.map(() => null);
	const at = (t: number) => Math.round((t * pcm.rate) / TICKS_PER_S);
	const frames = spans.map((s) =>
		s ? pitchFrames(pcm.samples, pcm.rate, { from: at(s.from), to: at(s.to) }) : null
	);
	const ref = voicedMedian(frames.filter((f) => f !== null));
	return frames.map((f) => (f ? classify(f, ref) : null));
}

export function alignScore(
	azure: Azure,
	hanzi: string,
	pinyin: string,
	pcm: Pcm | null = null
): Score | null {
	const chars = referenceHanzi(hanzi);
	const { clauses, aligned } = splitSyllables(pinyin, chars.length);
	const best = azure.NBest?.[0];
	if (!chars.length || !aligned || !best) return null;
	const heard = heardGraphemes(best.Words);
	let next = 0;
	const charSpans: (Span | null)[] = chars.map(() => null);
	const ok = chars.map((c, ci) => {
		const k = heard.findIndex((h, i) => i >= next && h.g === c);
		if (k < 0) return false;
		next = k + 1;
		charSpans[ci] = heard[k].span;
		return heard[k].s >= OK_MIN;
	});
	const syls = clauses.flat();
	const nextTone = clauses.flatMap((c) => c.map((_, j) => c[j + 1]?.tone));
	const ends = syls.map((_, i) => syls[i + 1]?.charIndex ?? chars.length);
	const heardTone = heardTones(
		pcm,
		syls.map((s, i) => syllableSpan(charSpans.slice(s.charIndex, ends[i])))
	);
	return {
		syllables: syls.map((s, i) => {
			const end = ends[i];
			const expected = expectedTone(s.tone);
			const n = nextTone[i];
			return {
				hanzi: chars.slice(s.charIndex, end).join(''),
				syl: s.syl,
				ok: ok.slice(s.charIndex, end).every(Boolean),
				tone: {
					expected,
					heard: heardTone[i],
					match: toneMatch(expected, heardTone[i], n === undefined ? undefined : expectedTone(n))
				}
			};
		}),
		score: Math.round(best.PronScore)
	};
}
