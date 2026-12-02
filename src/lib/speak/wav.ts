const RATE = 16_000;

export type Decoders = {
	at16k?: (blob: Blob) => Promise<Float32Array>;
	native?: (blob: Blob) => Promise<{ samples: Float32Array; rate: number }>;
};

export function encodeWav(samples: Float32Array, rate = RATE): Blob {
	const buf = new ArrayBuffer(44 + samples.length * 2);
	const v = new DataView(buf);
	const text = (at: number, s: string) => {
		for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
	};
	text(0, 'RIFF');
	v.setUint32(4, 36 + samples.length * 2, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, 1, true);
	v.setUint32(24, rate, true);
	v.setUint32(28, rate * 2, true);
	v.setUint16(32, 2, true);
	v.setUint16(34, 16, true);
	text(36, 'data');
	v.setUint32(40, samples.length * 2, true);
	samples.forEach((x, i) => {
		const s = Math.max(-1, Math.min(1, x));
		v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
	});
	return new Blob([buf], { type: 'audio/wav' });
}

export function downsample(samples: Float32Array, from: number, to = RATE): Float32Array {
	const out = new Float32Array(Math.round((samples.length * to) / from));
	const step = from / to;
	for (let i = 0; i < out.length; i++) {
		const at = i * step;
		const lo = Math.floor(at);
		const hi = Math.min(lo + 1, samples.length - 1);
		out[i] = samples[lo] + (samples[hi] - samples[lo]) * (at - lo);
	}
	return out;
}

async function decode16k(blob: Blob) {
	const ctx = new OfflineAudioContext(1, 1, RATE);
	return (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
}

async function decodeNative(blob: Blob) {
	const ctx = new AudioContext();
	try {
		const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
		return { samples: audio.getChannelData(0), rate: audio.sampleRate };
	} finally {
		void ctx.close().catch(() => {});
	}
}

export async function toWav(
	blob: Blob,
	{ at16k = decode16k, native = decodeNative }: Decoders = {}
): Promise<Blob> {
	try {
		return encodeWav(await at16k(blob));
	} catch {
		const { samples, rate } = await native(blob);
		return encodeWav(downsample(samples, rate));
	}
}
