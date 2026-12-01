import { CURRICULUM, LESSONS } from '#lib/curriculum/index.js';
import { apply, currentLevel, initialState, type Attempt, type State } from '#lib/study/index.js';
import { feed, gateRun, placementBlock, sectionRun, T } from '#lib/study/fixtures/runs.js';
import { describe, expect, it } from 'vitest';
import { roadmapLevel } from '../roadmap/roadmap';
import { thiChips } from './thi';

const MIN = 60_000;
const hsk1 = LESSONS.filter((l) => l.level === 1);

const lessonRuns = (l: (typeof hsk1)[number], i: number): Attempt[] => {
	const at = (k: number) => new Date(T.getTime() + (i * 10 + k) * MIN);
	return [
		...l.sections.flatMap((section, k) => sectionRun(l.id, section, `s-${l.id}-${section}`, at(k))),
		...gateRun(l.id, `g-${l.id}`, 10, at(9))
	];
};

const allHsk1Gates = (): State =>
	hsk1.reduce((s, l, i) => feed(s, lessonRuns(l, i)), initialState({ curriculum: CURRICULUM }));

const exam = (total: string): Attempt => ({
	id: `a:mock:${total}`,
	at: new Date(T.getTime() + 3_600_000).toISOString(),
	questionId: 'h1-mock-1',
	contentSha: 'fixture',
	correct: null,
	ms: 1000,
	answer: total,
	step: { kind: 'mock', level: 1, mode: 'exam' }
});

const lines = (s: State) => thiChips(s).chips.map((c) => c.line);

describe('thi flow through apply', () => {
	it('Given_LastHsk1GatePassed_Then_CurrentLevel2_Hsk1Ready_Hsk2After', () => {
		const s = allHsk1Gates();
		expect(hsk1.every((l) => s.lessons[l.id].passed)).toBe(true);
		expect(currentLevel(s)).toBe(2);
		expect(lines(s).slice(0, 2)).toEqual(['ready', 'after']);
		expect(thiChips(s).selected).toBe(1);
	});

	it('Given_LastHsk1GatePassed_Then_RoadmapLevel1Open_Level2After', () => {
		const s = allHsk1Gates();
		expect(roadmapLevel(s, 1).exams?.rows.find((e) => !e.part)?.status).toBe('open');
		expect(roadmapLevel(s, 2).exams?.rows.find((e) => !e.part)?.status).toBe('after');
	});

	it('Given_Exam130_Then_Hsk1Passed', () => {
		const s = apply(allHsk1Gates(), exam('130'), new Date(T.getTime() + 3_600_000)).state;
		expect(lines(s).slice(0, 2)).toEqual(['passed', 'next']);
		expect(thiChips(s).selected).toBe(2);
	});

	it('Given_PlacedIntoHsk3_When_ThiChips_Then_Hsk1Hsk2Passed_Hsk3Next', () => {
		const s = feed(
			feed(initialState({ curriculum: CURRICULUM }), placementBlock(1, 'p1', 9, T)),
			placementBlock(2, 'p2', 9, new Date(T.getTime() + 10 * MIN))
		);
		expect(s.placed).toBe(2);
		expect(lines(s).slice(0, 4)).toEqual(['passed', 'passed', 'next', 'after']);
	});
});
