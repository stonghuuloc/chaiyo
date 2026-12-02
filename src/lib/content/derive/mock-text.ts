import type { Mock } from '../schemas';
import type { ThinEntry } from './dictionary';
import { segment } from './seg';
import { thinEntries } from './thin';

export type MockSentence = { id: string; hanzi: string; seg: string[] };
export type MockText = { mockId: string; sentences: MockSentence[]; thin: ThinEntry[] };

const HAN = /\p{Script=Han}/u;

export const mockSentenceId = (mockId: string, text: string) => `${mockId}:${text}`;

export function mockText(mock: Mock, dict: ReadonlyMap<string, ThinEntry>): MockText {
	const texts = new Set<string>();
	for (const section of mock.sections)
		for (const part of section.parts)
			for (const item of part.items)
				for (const t of [item.text, item.q, item.why, ...(item.opts ?? part.opts ?? [])])
					if (t && HAN.test(t)) texts.add(t);
	const all = [...texts].sort();
	return {
		mockId: mock.id,
		sentences: all.map((hanzi) => ({
			id: mockSentenceId(mock.id, hanzi),
			hanzi,
			seg: segment(hanzi, new Set(), dict)
		})),
		thin: thinEntries(all, { lessonEntries: new Map(), dict })
	};
}
