import { describe, expect, it } from 'vitest';
import { dip, flat, glide, RATE, tone, wavBytes } from './fixtures/synth';
import { pitchFrames } from './pitch';
import { classify, expectedTone, toneMatch, voicedMedian } from './tone';
import { readWav } from './wav-read';

const frames = (s: Float32Array) => pitchFrames(s, RATE, { from: 0, to: s.length });
const heard = (s: Float32Array) => {
	const f = frames(s);
	return classify(f, voicedMedian([f]));
};

describe('classify', () => {
	it('Given_Flat220_When_Classify_Then_1', () => {
		expect(heard(tone(flat(220), 0.4))).toBe(1);
	});

	it('Given_Rise180To260_When_Classify_Then_2', () => {
		expect(heard(tone(glide(180, 260), 0.4))).toBe(2);
	});

	it('Given_Dip180_130_170_When_Classify_Then_3', () => {
		expect(heard(tone(dip(180, 130, 170), 0.4))).toBe(3);
	});

	it('Given_Fall260To160_When_Classify_Then_4', () => {
		expect(heard(tone(glide(260, 160), 0.4))).toBe(4);
	});

	it('Given_Flat150ms_When_Classify_Then_5', () => {
		expect(heard(tone(flat(220), 0.15))).toBe(5);
	});

	it('Given_60msVoiced_When_Classify_Then_Null', () => {
		expect(heard(tone(flat(220), 0.06))).toBeNull();
	});

	it('Given_LowFlatVsHighRef_When_Classify_Then_3', () => {
		const high = frames(tone(flat(260), 0.5));
		const low = frames(tone(flat(170), 0.3));
		expect(classify(low, voicedMedian([high, low]))).toBe(3);
	});

	it('Given_GapOf5Frames_When_Classify_Then_LongestRunOnly', () => {
		const fall = Array.from({ length: 12 }, (_, i) => 260 - i * 8);
		const f0 = Float64Array.from([...fall, 0, 0, 0, 0, 0, ...Array(30).fill(220)]);
		expect(classify(f0, 220)).toBe(1);
	});

	it('Given_NoReference_When_Classify_Then_Null', () => {
		expect(classify(new Float64Array(20).fill(220), 0)).toBeNull();
		expect(voicedMedian([new Float64Array(5)])).toBe(0);
	});
});

describe('expectedTone and toneMatch', () => {
	it('Given_Tone0_When_Expected_Then_5', () => {
		expect(expectedTone(0)).toBe(5);
		expect(expectedTone(3)).toBe(3);
	});

	it('Given_3Before3Heard2_When_Match_Then_True', () => {
		expect(toneMatch(3, 2, 3)).toBe(true);
	});

	it('Given_3Before4Heard2_When_Match_Then_False', () => {
		expect(toneMatch(3, 2, 4)).toBe(false);
		expect(toneMatch(3, 2, undefined)).toBe(false);
	});

	it('Given_HeardNull_When_Match_Then_Null', () => {
		expect(toneMatch(5, null, undefined)).toBeNull();
		expect(toneMatch(4, 4, undefined)).toBe(true);
	});

	it('Given_30sVoiced_When_ClassifyAll_Then_Under1500ms', () => {
		const contours = [flat(220), glide(180, 260), dip(180, 130, 170), glide(260, 160)];
		const parts = Array.from({ length: 100 }, (_, i) => tone(contours[i % 4], 0.3));
		const all = new Float32Array(30 * RATE);
		parts.forEach((p, i) => all.set(p, i * p.length));
		const buf = wavBytes(all);
		const t0 = performance.now();
		const pcm = readWav(buf)!;
		const spans = parts.map((p, i) => ({ from: i * p.length, to: (i + 1) * p.length }));
		const f = spans.map((s) => pitchFrames(pcm.samples, pcm.rate, s));
		const ref = voicedMedian(f);
		const tones = f.map((x) => classify(x, ref));
		const ms = performance.now() - t0;
		expect(tones.filter((t) => t !== null).length).toBe(100);
		expect(ms).toBeLessThan(1500);
	});
});
