import type { MockMode } from './run';

export const MOCK_RESULT = 'chaiyo.mock-result';

export type MockHandoff = {
	mockId: string;
	level: number;
	mode: MockMode;
	contentSha: string;
	picks: (string | null)[];
};

export function writeMockResult(storage: Pick<Storage, 'setItem'>, h: MockHandoff) {
	storage.setItem(MOCK_RESULT, JSON.stringify(h));
}

export function readMockResult(
	storage: Pick<Storage, 'getItem'>,
	mockId: string
): MockHandoff | null {
	try {
		const h = JSON.parse(storage.getItem(MOCK_RESULT) ?? 'null');
		return h?.mockId === mockId &&
			(h.mode === 'exam' || h.mode === 'practice') &&
			Array.isArray(h.picks)
			? h
			: null;
	} catch {
		return null;
	}
}

export function clearMockResult(storage: Pick<Storage, 'removeItem'>) {
	storage.removeItem(MOCK_RESULT);
}
