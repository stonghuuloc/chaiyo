import { initialState, type State } from '#lib/study/index.js';
import { describe, expect, it, vi } from 'vitest';
import { thiChips } from './thi';

const hsk1 = vi.hoisted(() =>
	Array.from({ length: 41 }, (_, n) => ({
		id: `h1-${String(n).padStart(2, '0')}`,
		level: 1,
		n,
		sections: [],
		words: []
	}))
);
vi.mock('#lib/curriculum/index.js', () => ({ LESSONS: hsk1 }));

const curriculum = {
	lessons: [...hsk1, { id: 'h2-01', level: 2, n: 41, sections: [], words: [] }]
};

const build = (passedTo: number): State => {
	const state = initialState({ curriculum });
	for (const l of hsk1) {
		state.lessons[l.id].unlocked = l.n <= passedTo + 1;
		state.lessons[l.id].passed = l.n <= passedTo;
	}
	if (passedTo === 40) state.lessons['h2-01'].unlocked = true;
	return state;
};

describe('thiChips with a 40-lesson HSK 1', () => {
	it('Given_Bai39Passed_When_ThiChips_Then_Next40', () => {
		expect(thiChips(build(39)).chips[0]).toEqual({
			level: 1,
			lock: false,
			line: 'next',
			lesson: 40
		});
	});

	it('Given_AllPassed_When_ThiChips_Then_Ready', () => {
		const view = thiChips(build(40));
		expect(view.chips[0]).toEqual({ level: 1, lock: false, line: 'ready' });
		expect(view.selected).toBe(1);
	});

	it('Given_AllPassed_When_ThiChips_Then_Hsk2After', () => {
		expect(thiChips(build(40)).chips[1]).toEqual({ level: 2, lock: true, line: 'after' });
	});
});
