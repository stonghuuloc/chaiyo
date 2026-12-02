import type { Tone } from '../content/derive/pinyin';

export type HeardTone = 1 | 2 | 3 | 4 | 5;

const MIN_FRAMES = 8;
const GAP = 3;
const NEUTRAL_S = 0.22;
const NEUTRAL_RNG = 4;
const DIP_START = 1.5;
const DIP_END = 1.0;
const RISE = 2.5;
const FALL = 3.0;
const LOW_MEAN = -2;
const LOW_RISE = 1;
const LEVEL_RNG = 3;
const FRAME_S = 0.01;

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

function longestRun(f0: Float64Array) {
	let best: [number, number] = [0, 0];
	let start = -1;
	let last = -1;
	let count = 0;
	let bestCount = 0;
	for (let i = 0; i < f0.length; i++) {
		if (!(f0[i] > 0)) continue;
		if (start < 0 || i - last > GAP) {
			start = i;
			count = 0;
		}
		last = i;
		count++;
		if (count > bestCount) {
			bestCount = count;
			best = [start, i];
		}
	}
	return { from: best[0], to: best[1], count: bestCount };
}

export function voicedMedian(frames: Float64Array[]): number {
	const v = frames.flatMap((f) => [...f].filter((x) => x > 0)).sort((a, b) => a - b);
	if (!v.length) return 0;
	const h = v.length >> 1;
	return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
}

export function classify(f0: Float64Array, refHz: number): HeardTone | null {
	const run = longestRun(f0);
	if (run.count < MIN_FRAMES || !(refHz > 0)) return null;
	const c: number[] = [];
	for (let i = run.from; i <= run.to; i++) if (f0[i] > 0) c.push(12 * Math.log2(f0[i] / refHz));
	const n = c.length;
	const q = Math.max(1, Math.floor(n / 5));
	const start = mean(c.slice(0, q));
	const end = mean(c.slice(-q));
	const lo = Math.min(...c);
	const mn = c.indexOf(lo);
	const rng = Math.max(...c) - lo;
	if (run.count * FRAME_S < NEUTRAL_S && rng < NEUTRAL_RNG) return 5;
	if (mn > 0.2 * n && mn < 0.8 * n && start - lo > DIP_START && end - lo > DIP_END) return 3;
	if (end - start > RISE && mn < 0.4 * n) return 2;
	if (start - end > FALL && mn > 0.6 * n) return 4;
	if (mean(c) <= LOW_MEAN && end - start <= LOW_RISE) return 3;
	if (rng < LEVEL_RNG) return 1;
	return end > start ? 2 : 4;
}

export const expectedTone = (t: Tone): HeardTone => (t === 0 ? 5 : t);

export function toneMatch(
	expected: HeardTone,
	heard: HeardTone | null,
	nextExpected: HeardTone | undefined
): boolean | null {
	if (heard === null) return null;
	if (heard === expected) return true;
	return expected === 3 && nextExpected === 3 && heard === 2;
}
