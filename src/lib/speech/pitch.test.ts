import { describe, expect, it } from 'vitest';
import { concatAt, flat, glide, RATE, silence, tone } from './fixtures/synth';
import { pitchFrames } from './pitch';

const whole = (s: Float32Array) => ({ from: 0, to: s.length });
const voiced = (f: Float64Array) => [...f].filter((x) => x > 0);

describe('pitchFrames', () => {
	it('Given_220HzTone_When_Pitch_Then_VoicedFramesWithin2Hz', () => {
		const s = tone(flat(220), 0.5);
		const v = voiced(pitchFrames(s, RATE, whole(s)));
		expect(v.length).toBeGreaterThan(40);
		v.forEach((hz) => expect(Math.abs(hz - 220)).toBeLessThanOrEqual(2));
	});

	it('Given_Glide180To260_When_Pitch_Then_MonotoneRise', () => {
		const s = tone(glide(180, 260), 0.4);
		const v = voiced(pitchFrames(s, RATE, whole(s)));
		expect(v.length).toBeGreaterThan(30);
		for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1] - 1);
		expect(v[0]).toBeLessThan(195);
		expect(v.at(-1)!).toBeGreaterThan(245);
	});

	it('Given_Silence_When_Pitch_Then_AllZero', () => {
		const s = silence(0.5);
		const f = pitchFrames(s, RATE, whole(s));
		expect(f.length).toBeGreaterThan(0);
		expect(voiced(f)).toEqual([]);
	});

	it('Given_1sSpanIn30s_When_Pitch_Then_98FramesOnly', () => {
		const s = concatAt([{ at: 10 * RATE, samples: tone(flat(220), 1) }], 30 * RATE);
		const f = pitchFrames(s, RATE, { from: 10 * RATE, to: 11 * RATE });
		expect(f.length).toBe(98);
		expect(voiced(f).length).toBe(98);
	});

	it('Given_SpanPastEnd_When_Pitch_Then_Clamped', () => {
		const s = tone(flat(220), 0.5);
		expect(pitchFrames(s, RATE, { from: s.length - 1600, to: s.length + 10_000 }).length).toBe(8);
		expect(pitchFrames(s, RATE, { from: s.length - 100, to: s.length + 10_000 }).length).toBe(0);
	});
});
