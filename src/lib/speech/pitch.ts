export type Span = { from: number; to: number };

const YIN_THRESHOLD = 0.15;
const MIN_RMS = 0.01;
const F_MIN = 70;
const F_MAX = 400;

export function pitchFrames(samples: Float32Array, rate: number, span: Span): Float64Array {
	const w = Math.round(0.03 * rate);
	const hop = Math.round(0.01 * rate);
	const lo = Math.max(0, Math.floor(rate / F_MAX));
	const hi = Math.min(w - 1, Math.ceil(rate / F_MIN));
	const from = Math.max(0, span.from);
	const to = Math.min(samples.length, span.to);
	const count = to - from >= w ? Math.floor((to - from - w) / hop) + 1 : 0;
	const out = new Float64Array(count);
	const d = new Float64Array(hi + 1);
	for (let f = 0; f < count; f++) {
		const s = from + f * hop;
		let energy = 0;
		for (let j = 0; j < w; j++) energy += samples[s + j] * samples[s + j];
		if (Math.sqrt(energy / w) < MIN_RMS) continue;
		let sum = 0;
		d[0] = 1;
		for (let tau = 1; tau <= hi; tau++) {
			let acc = 0;
			for (let j = s, end = s + w - tau; j < end; j++) {
				const x = samples[j] - samples[j + tau];
				acc += x * x;
			}
			sum += acc;
			d[tau] = sum > 0 ? (acc * tau) / sum : 1;
		}
		let tau = lo;
		while (tau <= hi && d[tau] >= YIN_THRESHOLD) tau++;
		if (tau > hi) continue;
		while (tau + 1 <= hi && d[tau + 1] < d[tau]) tau++;
		const a = d[tau - 1];
		const c = tau + 1 <= hi ? d[tau + 1] : d[tau];
		const den = a + c - 2 * d[tau];
		const shift = den > 0 ? (a - c) / (2 * den) : 0;
		out[f] = rate / (tau + shift);
	}
	return out;
}
