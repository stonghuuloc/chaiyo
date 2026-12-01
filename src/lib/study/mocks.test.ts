import { describe, expect, it } from 'vitest';
import { apply, bestMock, initialState, type Attempt, type State } from '#lib/study/index.js';
import { MOCK_PASS, MOCKS, mocksFor, thiLevel } from '#lib/mock/index.js';

const now = new Date('2026-12-01T03:00:00Z');
const curriculum = {
	lessons: [
		{ id: 'a', level: 1, sections: [], words: [] },
		{ id: 'b', level: 2, sections: [], words: [] },
		{ id: 'c', level: 3, sections: [], words: [] }
	]
};

const attempt = (answer: string | undefined, mode: 'exam' | 'practice' = 'exam'): Attempt => ({
	id: `x-${answer}-${mode}`,
	at: now.toISOString(),
	questionId: 'h1-mock-1',
	contentSha: 's',
	correct: null,
	ms: 0,
	answer,
	step: { kind: 'mock', level: 1, mode }
});

const fold = (list: Attempt[], s: State = initialState({ curriculum })) =>
	list.reduce((st, a) => apply(st, a, now).state, s);

const atLevel = (level: number, placed = 0): State => {
	const s = initialState({ curriculum });
	for (const l of curriculum.lessons) s.lessons[l.id].unlocked = l.level <= level;
	s.placed = placed;
	return s;
};

describe('bestMock', () => {
	it('Given_Exam135Then110_When_Best_Then_135', () => {
		expect(bestMock(fold([attempt('135'), attempt('110')]), 'h1-mock-1')).toBe(135);
	});

	it('Given_Practice190_When_Best_Then_Unchanged', () => {
		expect(bestMock(fold([attempt('135'), attempt('190', 'practice')]), 'h1-mock-1')).toBe(135);
	});

	it('Given_NonNumericAnswer_When_Best_Then_Ignored', () => {
		expect(bestMock(fold([attempt('abc'), attempt(undefined)]), 'h1-mock-1')).toBeUndefined();
		expect(bestMock(fold([attempt('120'), attempt('abc')]), 'h1-mock-1')).toBe(120);
	});

	it('Given_None_When_Best_Then_Undefined', () => {
		expect(bestMock(initialState(), 'h1-mock-1')).toBeUndefined();
		expect(initialState().mocks).toEqual({});
	});
});

describe('thiLevel', () => {
	it('Given_Level1_When_ThiLevel_Then_1', () => {
		expect(thiLevel(atLevel(1))).toBe(1);
	});

	it('Given_Level2NoExamPass_When_ThiLevel_Then_1', () => {
		expect(thiLevel(fold([attempt('119')], atLevel(2)))).toBe(1);
	});

	it('Given_Exam130_When_ThiLevel_Then_2', () => {
		expect(thiLevel(fold([attempt('130')], atLevel(2)))).toBe(2);
	});

	it('Given_Exam130AtLevel1_When_ThiLevel_Then_CappedAt1', () => {
		expect(thiLevel(fold([attempt('130')], atLevel(1)))).toBe(1);
	});

	it('Given_Placed2Level3_When_ThiLevel_Then_3', () => {
		expect(thiLevel(atLevel(3, 2))).toBe(3);
	});
});

describe('MOCKS', () => {
	it('Given_Level1_When_MocksFor_Then_H1Mock1', () => {
		expect(mocksFor(1).map((m) => m.id)).toEqual(['h1-mock-1']);
		expect(mocksFor(2)).toEqual([]);
		expect(MOCKS).toHaveLength(1);
		expect(MOCK_PASS).toBe(120);
	});
});
