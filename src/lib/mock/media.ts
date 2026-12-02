import type { Mock } from '../content/schemas';

export type MediaKey = { src: string; key: string; type: 'audio/mpeg' | 'image/png' };

export const PIC: readonly string[] = ['pic3', 'pic6', 'rpic6'];

const dir = (mockId: string) => `mock-${mockId.slice(0, mockId.indexOf('-'))}`;

export const clipKey = (mockId: string, n: number) =>
	`mock/${mockId}/q${String(n).padStart(2, '0')}`;

export const picKey = (mockId: string, word: string) => `words/${dir(mockId)}/${word}`;

export function mediaKeys(mock: Mock): MediaKey[] {
	const parts = mock.sections.flatMap((s) => s.parts);
	const clips = parts
		.flatMap((p) => p.items)
		.filter((i) => i.say)
		.map((_, i): MediaKey => {
			const key = clipKey(mock.id, i + 1);
			return {
				src: `prototype/audio/${dir(mock.id)}/${key.slice(key.lastIndexOf('/') + 1)}.mp3`,
				key: `${key}.mp3`,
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
		...[...pics].map((k): MediaKey => {
			const key = picKey(mock.id, k);
			return { src: `assets/${key}.png`, key: `${key}.png`, type: 'image/png' };
		})
	];
}
