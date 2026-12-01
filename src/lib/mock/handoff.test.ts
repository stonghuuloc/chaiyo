import { describe, expect, it } from 'vitest';
import {
	MOCK_RESULT,
	clearMockResult,
	readMockResult,
	writeMockResult,
	type MockHandoff
} from './handoff';

const memory = () => {
	const data = new Map<string, string>();
	return {
		data,
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => void data.set(k, v),
		removeItem: (k: string) => void data.delete(k)
	};
};

const handoff: MockHandoff = {
	mockId: 'h1-mock-1',
	level: 1,
	mode: 'exam',
	contentSha: 'sha1',
	picks: ['feiji', null, ...Array(38).fill(null)]
};

describe('mock result hand-off', () => {
	it('Given_Write_When_Read_Then_Same', () => {
		const s = memory();
		writeMockResult(s, handoff);
		expect([...s.data.keys()]).toEqual([MOCK_RESULT]);
		expect(MOCK_RESULT).toBe('chaiyo.mock-result');
		expect(readMockResult(s, 'h1-mock-1')).toEqual(handoff);
	});

	it('Given_OtherMockId_Then_Null', () => {
		const s = memory();
		writeMockResult(s, handoff);
		expect(readMockResult(s, 'h2-mock-1')).toBeNull();
	});

	it('Given_BadJson_Then_Null', () => {
		const s = memory();
		s.setItem(MOCK_RESULT, '{nope');
		expect(readMockResult(s, 'h1-mock-1')).toBeNull();
	});

	it('Given_NoPicks_Then_Null', () => {
		const s = memory();
		const { picks: _, ...rest } = handoff;
		s.setItem(MOCK_RESULT, JSON.stringify(rest));
		expect(readMockResult(s, 'h1-mock-1')).toBeNull();
	});

	it('Given_BadMode_Then_Null', () => {
		const s = memory();
		s.setItem(MOCK_RESULT, JSON.stringify({ ...handoff, mode: 'x' }));
		expect(readMockResult(s, 'h1-mock-1')).toBeNull();
	});

	it('Given_Empty_Then_Null', () => {
		expect(readMockResult(memory(), 'h1-mock-1')).toBeNull();
	});

	it('Given_Clear_Then_Null', () => {
		const s = memory();
		writeMockResult(s, handoff);
		clearMockResult(s);
		expect(readMockResult(s, 'h1-mock-1')).toBeNull();
	});
});
