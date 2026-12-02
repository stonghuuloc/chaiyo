export const RATE = 16_000;

export const flat = (hz: number) => () => hz;
export const glide = (a: number, b: number) => (t: number) => a + (b - a) * t;
export const dip = (a: number, low: number, b: number) => (t: number) =>
	t < 0.5 ? a + (low - a) * (t / 0.5) : low + (b - low) * ((t - 0.5) / 0.5);

export function tone(f0: (t: number) => number, seconds: number, rate = RATE): Float32Array {
	const n = Math.round(seconds * rate);
	const out = new Float32Array(n);
	let phase = 0;
	for (let i = 0; i < n; i++) {
		phase += (2 * Math.PI * f0(i / n)) / rate;
		out[i] =
			(0.3 * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.25 * Math.sin(3 * phase))) / 1.75;
	}
	return out;
}

export const silence = (seconds: number, rate = RATE) =>
	new Float32Array(Math.round(seconds * rate));

export function concatAt(pieces: { at: number; samples: Float32Array }[], total: number) {
	const out = new Float32Array(total);
	for (const p of pieces) out.set(p.samples.subarray(0, Math.max(0, total - p.at)), p.at);
	return out;
}

export function wavBytes(
	samples: Float32Array,
	rate = RATE,
	o: { channels?: number; bits?: number; extraChunk?: boolean; truncate?: number } = {}
): ArrayBuffer {
	const channels = o.channels ?? 1;
	const bits = o.bits ?? 16;
	const bytesPer = bits / 8;
	const dataLen = samples.length * bytesPer * channels;
	const extra = o.extraChunk ? 8 + 5 + 1 : 0;
	const buf = new ArrayBuffer(44 + extra + dataLen);
	const v = new DataView(buf);
	const text = (at: number, s: string) => {
		for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
	};
	text(0, 'RIFF');
	v.setUint32(4, 36 + extra + dataLen, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true);
	v.setUint16(22, channels, true);
	v.setUint32(24, rate, true);
	v.setUint32(28, rate * bytesPer * channels, true);
	v.setUint16(32, bytesPer * channels, true);
	v.setUint16(34, bits, true);
	let at = 36;
	if (o.extraChunk) {
		text(at, 'LIST');
		v.setUint32(at + 4, 5, true);
		text(at + 8, 'INFOx');
		at += 8 + 5 + 1;
	}
	text(at, 'data');
	v.setUint32(at + 4, dataLen + (o.truncate ?? 0), true);
	at += 8;
	for (let i = 0; i < samples.length; i++) {
		const s = Math.max(-1, Math.min(1, samples[i]));
		for (let c = 0; c < channels; c++, at += bytesPer) {
			if (bits === 8) v.setUint8(at, Math.round(128 + s * 127));
			else v.setInt16(at, s < 0 ? s * 0x8000 : s * 0x7fff, true);
		}
	}
	return buf;
}
