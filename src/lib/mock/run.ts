import { AUDIO_BASE } from '../audio/base';
import type { Mock, MockSection } from '../content/schemas';
import { PIC, clipKey, picKey } from './media';

export type MockMode = 'exam' | 'practice';
type MockPart = MockSection['parts'][number];
type MockItem = MockPart['items'][number];

export type RunItem = {
	mockId: string;
	section: number;
	part: MockPart;
	partIndex: number;
	index: number;
	item: MockItem;
	opts: string[];
	pic: boolean;
	last: boolean;
	clip?: string;
};

export type Run = {
	mock: Mock;
	mode: MockMode;
	items: RunItem[];
	phase: 'intro' | 'item' | 'done';
	section: number;
	n: number;
	picks: (string | null)[];
	plays: number[];
	left: number;
	deadline: number;
};

const LETTERS = 'ABCDEF';

function flatten(mock: Mock): RunItem[] {
	let clips = 0;
	const items = mock.sections.flatMap((s, section) =>
		s.parts.flatMap((part, partIndex) =>
			part.items.map((item, index) => ({
				mockId: mock.id,
				section,
				part,
				partIndex,
				index,
				item,
				opts: part.opts ?? item.opts ?? [],
				pic: PIC.includes(part.type),
				last: false,
				...(item.say ? { clip: clipKey(mock.id, ++clips) } : {})
			}))
		)
	);
	return items.map((e, i) => ({ ...e, last: items[i + 1]?.section !== e.section }));
}

export function createRun(mock: Mock, mode: MockMode): Run {
	const items = flatten(mock);
	return {
		mock,
		mode,
		items,
		phase: 'intro',
		section: 0,
		n: 0,
		picks: items.map(() => null),
		plays: items.map(() => 0),
		left: 0,
		deadline: 0
	};
}

export function start(run: Run, now: number): Run {
	if (run.phase !== 'intro') return run;
	const left = run.mode === 'exam' ? run.mock.sections[run.section].minutes * 60 : 0;
	return { ...run, phase: 'item', left, deadline: now + left * 1000 };
}

export function timeUp(run: Run): Run {
	const section = run.section + 1;
	if (section >= run.mock.sections.length) return { ...run, phase: 'done', left: 0 };
	return {
		...run,
		phase: 'intro',
		section,
		n: run.items.findIndex((e) => e.section === section),
		left: 0
	};
}

export function pick(run: Run, choice: string): Run {
	if (run.phase !== 'item') return run;
	const picks = run.picks.with(run.n, choice);
	return run.items[run.n].last ? timeUp({ ...run, picks }) : { ...run, picks, n: run.n + 1 };
}

export function tick(run: Run, now: number): Run {
	if (run.mode !== 'exam' || run.phase !== 'item') return run;
	const left = Math.max(0, Math.ceil((run.deadline - now) / 1000));
	if (left === 0) return timeUp(run);
	return left === run.left ? run : { ...run, left };
}

export function playsLeft(run: Run): number | null {
	const cap = run.mock.sections[run.section].plays;
	return run.mode === 'practice' || cap === undefined ? null : Math.max(0, cap - run.plays[run.n]);
}

export const canPlay = (run: Run) => playsLeft(run) !== 0;

export const played = (run: Run): Run =>
	canPlay(run) ? { ...run, plays: run.plays.with(run.n, run.plays[run.n] + 1) } : run;

export const refund = (run: Run, n: number): Run =>
	run.plays[n] > 0 ? { ...run, plays: run.plays.with(n, run.plays[n] - 1) } : run;

export const answered = (run: Run) => run.picks.filter((p) => p !== null).length;

const pad = (v: number) => String(v).padStart(2, '0');
export const clock = (s: number) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;

export const letter = (opts: string[], o: string) => LETTERS[opts.indexOf(o)];

export const picUrl = (mockId: string, word: string) => `${AUDIO_BASE}/${picKey(mockId, word)}.png`;
