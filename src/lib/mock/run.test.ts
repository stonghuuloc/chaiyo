import { describe, expect, it } from 'vitest';
import { AUDIO_BASE } from '../audio/base';
import { h1Mock } from './fixtures/h1-mock';
import {
	answered,
	canPlay,
	clock,
	createRun,
	letter,
	pick,
	picUrl,
	played,
	playsLeft,
	refund,
	start,
	tick,
	timeUp,
	type Run
} from './run';

const mock = h1Mock();

const times = (run: Run, n: number, f: (r: Run) => Run) => {
	let r = run;
	for (let i = 0; i < n; i++) r = f(r);
	return r;
};

const T0 = 50_000;

const ticks = (run: Run, t0: number, n: number) => {
	let r = run;
	for (let s = 1; s <= n; s++) r = tick(r, t0 + s * 1000);
	return r;
};

const answerAll = (run: Run) => {
	let r = run;
	while (r.phase !== 'done') {
		if (r.phase === 'intro') r = start(r, T0);
		else r = pick(r, r.items[r.n].item.ans);
	}
	return r;
};

describe('mock run', () => {
	it('Given_New_Then_IntroSection0_40BlankPicks', () => {
		const r = createRun(mock, 'exam');
		expect([r.phase, r.section, r.n, r.left]).toEqual(['intro', 0, 0, 0]);
		expect(r.picks).toEqual(Array(40).fill(null));
		expect(r.plays).toEqual(Array(40).fill(0));
		expect(r.items).toHaveLength(40);
	});

	it('Given_Exam_When_Start_Then_Left720', () => {
		const r = start(createRun(mock, 'exam'), T0);
		expect([r.phase, r.left]).toEqual(['item', 720]);
		expect(r.deadline).toBe(T0 + 720_000);
	});

	it('Given_Practice_When_Start_Then_Left0', () => {
		const r = start(createRun(mock, 'practice'), T0);
		expect([r.phase, r.left]).toEqual(['item', 0]);
	});

	it('Given_Nghe7Answered_When_720Ticks_Then_DocIntro_Items8To20Null', () => {
		let r = start(createRun(mock, 'exam'), T0);
		r = times(r, 7, (x) => pick(x, x.items[x.n].item.ans));
		r = ticks(r, T0, 719);
		expect([r.phase, r.section, r.left]).toEqual(['item', 0, 1]);
		r = tick(r, T0 + 720_000);
		expect([r.phase, r.section, r.n, r.left]).toEqual(['intro', 1, 20, 0]);
		expect(answered(r)).toBe(7);
		expect(r.picks.slice(7, 20)).toEqual(Array(13).fill(null));
	});

	it('Given_Doc_When_1200Ticks_Then_Done', () => {
		let r = start(timeUp(start(createRun(mock, 'exam'), 0)), T0);
		expect(r.left).toBe(1200);
		r = ticks(r, T0, 1199);
		expect(r.phase).toBe('item');
		r = tick(r, T0 + 1_200_000);
		expect(r.phase).toBe('done');
	});

	it('Given_Exam_When_ClockJumps300sWithoutTicks_Then_Left420', () => {
		const r = tick(start(createRun(mock, 'exam'), T0), T0 + 300_000);
		expect([r.phase, r.section, r.left]).toEqual(['item', 0, 420]);
	});

	it('Given_Exam_When_SubSecond_Then_SameRun_LeftRoundsUp', () => {
		const r = start(createRun(mock, 'exam'), T0);
		expect(tick(r, T0 + 999)).toBe(r);
		expect(tick(r, T0 + 1_001).left).toBe(719);
	});

	it('Given_Exam_When_ReturnPastDeadline_Then_TimeUpOnce', () => {
		let r = start(createRun(mock, 'exam'), T0);
		r = tick(r, T0 + 900_000);
		expect([r.phase, r.section, r.n, r.left]).toEqual(['intro', 1, 20, 0]);
		expect(tick(r, T0 + 901_000)).toBe(r);
		expect(tick(r, T0 + 5_000_000)).toBe(r);
	});

	it('Given_DocStartedLater_Then_DeadlineFromDocStart', () => {
		let r = tick(start(createRun(mock, 'exam'), T0), T0 + 720_000);
		r = start(r, T0 + 3_600_000);
		expect(tick(r, T0 + 3_660_000).left).toBe(1140);
	});

	it('Given_Practice_When_Tick_Then_Same', () => {
		const r = start(createRun(mock, 'practice'), T0);
		expect(tick(r, T0 + 9_000_000)).toBe(r);
	});

	it('Given_TickAtIntro_Then_Same', () => {
		const r = createRun(mock, 'exam');
		expect(tick(r, T0)).toBe(r);
	});

	it('Given_ExamNghe_When_2Plays_Then_CanPlayFalse', () => {
		let r = start(createRun(mock, 'exam'), T0);
		expect([canPlay(r), playsLeft(r)]).toEqual([true, 2]);
		r = played(r);
		expect([canPlay(r), playsLeft(r)]).toEqual([true, 1]);
		r = played(r);
		expect([canPlay(r), playsLeft(r)]).toEqual([false, 0]);
		expect(played(r)).toBe(r);
		const next = pick(r, 'feiji');
		expect([canPlay(next), playsLeft(next)]).toEqual([true, 2]);
	});

	it('Given_Refund_Then_PlayBack_NeverBelow0', () => {
		let r = played(played(start(createRun(mock, 'exam'), T0)));
		expect(canPlay(r)).toBe(false);
		r = refund(r, 0);
		expect([canPlay(r), playsLeft(r)]).toEqual([true, 1]);
		r = refund(refund(r, 0), 0);
		expect(r.plays[0]).toBe(0);
	});

	it('Given_RefundEarlierItem_Then_OnlyThatItem', () => {
		let r = played(start(createRun(mock, 'exam'), T0));
		r = played(pick(r, 'feiji'));
		r = refund(r, 0);
		expect(r.plays.slice(0, 2)).toEqual([0, 1]);
	});

	it('Given_ExamDoc_Then_CanPlayTrue', () => {
		const r = start(timeUp(start(createRun(mock, 'exam'), T0)), T0);
		expect([canPlay(r), playsLeft(r)]).toEqual([true, null]);
	});

	it('Given_Practice_When_5Plays_Then_CanPlayTrue', () => {
		const r = times(start(createRun(mock, 'practice'), T0), 5, played);
		expect(r.plays[0]).toBe(5);
		expect([canPlay(r), playsLeft(r)]).toEqual([true, null]);
	});

	it('Given_40Picks_When_Exam_Then_Done40', () => {
		const r = answerAll(createRun(mock, 'exam'));
		expect(r.phase).toBe('done');
		expect(r.picks).toHaveLength(40);
		expect(answered(r)).toBe(40);
	});

	it('Given_40Picks_When_Practice_Then_Done40', () => {
		const r = answerAll(createRun(mock, 'practice'));
		expect(r.phase).toBe('done');
		expect(answered(r)).toBe(40);
	});

	it('Given_PickItem20_Then_DocIntro', () => {
		let r = start(createRun(mock, 'exam'), T0);
		r = times(r, 19, (x) => pick(x, x.items[x.n].item.ans));
		expect([r.phase, r.n]).toEqual(['item', 19]);
		r = pick(r, r.items[19].item.ans);
		expect([r.phase, r.section, r.n, r.left]).toEqual(['intro', 1, 20, 0]);
	});

	it('Given_PickAtIntro_Then_Same', () => {
		const r = createRun(mock, 'exam');
		expect(pick(r, 'feiji')).toBe(r);
	});

	it('Given_Pic3_Then_PicTrue_Opts3', () => {
		const e = createRun(mock, 'exam').items[0];
		expect([e.pic, e.opts, e.part.type, e.index]).toEqual([
			true,
			['huoche', 'feiji', 'xuexiao'],
			'pic3',
			0
		]);
	});

	it('Given_Pic6_Then_OptsFromPart', () => {
		const e = createRun(mock, 'exam').items[10];
		expect([e.pic, e.part.type, e.opts.length]).toEqual([true, 'pic6', 6]);
		expect(e.opts).toEqual(mock.sections[0].parts[2].opts);
	});

	it('Given_Text_Then_PicFalse', () => {
		const items = createRun(mock, 'exam').items;
		expect([items[5].pic, items[25].pic]).toEqual([false, false]);
		expect(items[20].pic).toBe(true);
	});

	it('Given_Item1_Then_ClipQ01', () => {
		const items = createRun(mock, 'exam').items;
		expect(items[0].clip).toBe('mock/h1-mock-1/q01');
		expect(items[19].clip).toBe('mock/h1-mock-1/q20');
		expect(items[20].clip).toBeUndefined();
	});

	it('Given_Item20And40_Then_Last', () => {
		const items = createRun(mock, 'exam').items;
		expect(items.flatMap((e, i) => (e.last ? [i + 1] : []))).toEqual([20, 40]);
		expect(items.map((e) => e.section).filter((s) => s === 1)).toHaveLength(20);
	});

	it('Given_Clock_Then_MmSs', () => {
		expect(clock(59)).toBe('00:59');
		expect(clock(720)).toBe('12:00');
		expect(clock(0)).toBe('00:00');
	});

	it('Given_Opts_Then_LetterAtoF', () => {
		const opts = ['a', 'b', 'c', 'd', 'e', 'f'];
		expect(opts.map((o) => letter(opts, o))).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
	});

	it('Given_Feiji_Then_PicUrl', () => {
		expect(picUrl(mock.id, 'feiji')).toBe(`${AUDIO_BASE}/words/mock-h1/feiji.png`);
	});
});
