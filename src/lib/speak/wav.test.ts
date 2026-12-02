import { describe, expect, it } from 'vitest';
import { downsample, encodeWav, toWav } from './wav';

const view = async (blob: Blob) => new DataView(await blob.arrayBuffer());
const ascii = (v: DataView, at: number) =>
	String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)));

describe('wav', () => {
	it('Given_16000Samples_When_Encode_Then_32044BytesRiffHeader', async () => {
		// Act
		const wav = encodeWav(new Float32Array(16_000));

		// Assert
		const v = await view(wav);
		expect(wav.type).toBe('audio/wav');
		expect(wav.size).toBe(32_044);
		expect([ascii(v, 0), ascii(v, 8), ascii(v, 12), ascii(v, 36)]).toEqual([
			'RIFF',
			'WAVE',
			'fmt ',
			'data'
		]);
		expect(v.getUint32(4, true)).toBe(32_036);
		expect(v.getUint16(20, true)).toBe(1);
		expect(v.getUint16(22, true)).toBe(1);
		expect(v.getUint32(24, true)).toBe(16_000);
		expect(v.getUint32(28, true)).toBe(32_000);
		expect(v.getUint16(32, true)).toBe(2);
		expect(v.getUint16(34, true)).toBe(16);
		expect(v.getUint32(40, true)).toBe(32_000);
	});

	it('Given_FullScale_When_Encode_Then_32767AndMinus32768', async () => {
		// Act
		const v = await view(encodeWav(Float32Array.of(1, -1, 0)));

		// Assert
		expect([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)]).toEqual([
			32767, -32768, 0
		]);
	});

	it('Given_Over1_When_Encode_Then_Clamped', async () => {
		// Act
		const v = await view(encodeWav(Float32Array.of(1.5, -2)));

		// Assert
		expect([v.getInt16(44, true), v.getInt16(46, true)]).toEqual([32767, -32768]);
	});

	it('Given_Decoder_When_ToWav_Then_EncodesDecodedChannelAt16k', async () => {
		// Arrange
		const input = new Blob(['webm'], { type: 'audio/webm' });
		const seen: Blob[] = [];
		const at16k = async (b: Blob) => {
			seen.push(b);
			return new Float32Array(16_000).fill(0.5);
		};

		// Act
		const wav = await toWav(input, { at16k });

		// Assert
		const v = await view(wav);
		expect(seen).toEqual([input]);
		expect(wav.size).toBe(32_044);
		expect(v.getUint32(24, true)).toBe(16_000);
		expect(v.getInt16(44, true)).toBe(16383);
	});

	it('Given_16kRefused_When_ToWav_Then_48kDownsampledTo32044Bytes', async () => {
		// Arrange
		const at16k = async () => {
			throw new Error('NotSupportedError');
		};
		const native = async () => ({ samples: new Float32Array(48_000), rate: 48_000 });

		// Act
		const wav = await toWav(new Blob(['mp4']), { at16k, native });

		// Assert
		expect(wav.type).toBe('audio/wav');
		expect(wav.size).toBe(32_044);
	});

	it('Given_48000Samples_When_Downsample48kTo16k_Then_16000', () => {
		// Arrange
		const ramp = Float32Array.from({ length: 48_000 }, (_, i) => i / 48_000);

		// Act
		const out = downsample(ramp, 48_000, 16_000);

		// Assert
		expect(out).toHaveLength(16_000);
		expect(out[0]).toBe(0);
		expect(out[1]).toBeCloseTo(3 / 48_000, 6);
	});

	it('Given_BothDecodesThrow_When_ToWav_Then_Rejects', async () => {
		// Arrange
		const fail = async () => {
			throw new Error('EncodingError');
		};

		// Act / Assert
		await expect(toWav(new Blob(['x']), { at16k: fail, native: fail })).rejects.toThrow(
			'EncodingError'
		);
	});
});
