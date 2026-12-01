import type { Mock } from '../content/schemas';

export type MediaKey = { src: string; key: string; type: 'audio/mpeg' | 'image/png' };

const PIC: readonly string[] = ['pic3', 'pic6', 'rpic6'];

export function mediaKeys(mock: Mock): MediaKey[] {
	const parts = mock.sections.flatMap((s) => s.parts);
	const clips = parts
		.flatMap((p) => p.items)
		.filter((i) => i.say)
		.map((_, i): MediaKey => {
			const nn = String(i + 1).padStart(2, '0');
			return {
				src: `prototype/audio/mock-h1/q${nn}.mp3`,
				key: `mock/${mock.id}/q${nn}.mp3`,
				type: 'audio/mpeg'
			};
		});
	const pics = new Set(
		parts
			.filter((p) => PIC.includes(p.type))
			.flatMap((p) => p.opts ?? p.items.flatMap((i) => i.opts ?? []))
	);
	return [
		...clips,
		...[...pics].map((k): MediaKey => ({
			src: `assets/words/mock-h1/${k}.png`,
			key: `words/mock-h1/${k}.png`,
			type: 'image/png'
		}))
	];
}
