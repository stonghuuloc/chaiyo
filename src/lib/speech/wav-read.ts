export type Pcm = { samples: Float32Array; rate: number };

export function readWav(buf: ArrayBuffer): Pcm | null {
	if (buf.byteLength < 12) return null;
	const v = new DataView(buf);
	const tag = (at: number) => String.fromCharCode(...new Uint8Array(buf, at, 4));
	if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
	let rate = 0;
	for (let at = 12; at + 8 <= buf.byteLength;) {
		const id = tag(at);
		const size = v.getUint32(at + 4, true);
		const body = at + 8;
		if (body + size > buf.byteLength) return null;
		if (id === 'fmt ') {
			if (size < 16) return null;
			if (v.getUint16(body, true) !== 1 || v.getUint16(body + 2, true) !== 1) return null;
			if (v.getUint16(body + 14, true) !== 16) return null;
			if (v.getUint32(body + 4, true) !== 16_000) return null;
				rate = 16_000;
		} else if (id === 'data') {
			if (!rate) return null;
			const samples = new Float32Array(size >> 1);
			for (let i = 0; i < samples.length; i++) samples[i] = v.getInt16(body + i * 2, true) / 32768;
			return { samples, rate };
		}
		at = body + size + (size & 1);
	}
	return null;
}
