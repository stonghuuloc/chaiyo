import { describe, expect, it } from 'vitest';
import { encodeWav } from '../speak/wav';
import { flat, tone, wavBytes } from './fixtures/synth';
import { readWav } from './wav-read';

const samples = tone(flat(220), 0.1);

describe('readWav', () => {
	it('Given_S2Wav16k_When_Read_Then_SamplesAndRate16000', async () => {
		const buf = await encodeWav(samples).arrayBuffer();
		const out = readWav(buf);
		expect(out?.rate).toBe(16_000);
		expect(out?.samples.length).toBe(samples.length);
		out!.samples.forEach((x, i) => expect(Math.abs(x - samples[i])).toBeLessThan(1e-4));
	});

	it('Given_ListChunkBeforeData_When_Read_Then_Samples', () => {
		const out = readWav(wavBytes(samples, 16_000, { extraChunk: true }));
		expect(out?.samples.length).toBe(samples.length);
		expect(Math.abs(out!.samples[10] - samples[10])).toBeLessThan(1e-4);
	});

	it('Given_Stereo_When_Read_Then_Null', () => {
		expect(readWav(wavBytes(samples, 16_000, { channels: 2 }))).toBeNull();
	});

	it('Given_Rate40_When_Read_Then_Null', () => {
		expect(readWav(wavBytes(samples, 40))).toBeNull();
	});

	it('Given_8Bit_When_Read_Then_Null', () => {
		expect(readWav(wavBytes(samples, 16_000, { bits: 8 }))).toBeNull();
	});

	it('Given_NotRiff_When_Read_Then_Null', () => {
		expect(readWav(new TextEncoder().encode('RIFF-AUDIO-MARKER').buffer)).toBeNull();
		expect(
			readWav(new TextEncoder().encode('OggS................................').buffer)
		).toBeNull();
	});

	it('Given_TruncatedData_When_Read_Then_Null', () => {
		expect(readWav(wavBytes(samples, 16_000, { truncate: 100 }))).toBeNull();
	});
});
