import { flushSync, mount, tick, unmount } from 'svelte';
import { CURRICULUM } from '#lib/curriculum/index.js';
import type { Ledger } from '#lib/ledger/index.js';
import { initialState } from '#lib/study/index.js';
import { h1Mock } from '#lib/mock/fixtures/h1-mock.js';
import { MOCK_RESULT } from '#lib/mock/handoff.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/paths', () => ({
	resolve: (id: string) => id.replace('/(app)', '')
}));

const hoisted = vi.hoisted(() => ({
	player: { play: vi.fn(async () => true), pause: vi.fn() },
	loaded: true,
	loadError: false,
	ledger: vi.fn(),
	lookup: vi.fn(async (sentenceId: string, i: number) => ({
		hanzi: '我',
		pinyin: 'wǒ',
		hanviet: 'ngã',
		meaning: 'tôi',
		sentenceId,
		start: i
	})),
	beforeNavigate: vi.fn()
}));
vi.mock('$app/navigation', () => ({ beforeNavigate: hoisted.beforeNavigate }));
vi.mock('#lib/audio/index.js', () => ({
	get player() {
		if (hoisted.loadError) throw new Error('audio load failed');
		return hoisted.loaded ? hoisted.player : null;
	}
}));
vi.mock('#lib/learner/index.js', () => ({ learnerLedger: hoisted.ledger }));
vi.mock('#lib/catalog/app.js', () => ({
	catalog: {
		lookup: hoisted.lookup,
		thin: async () => null,
		find: async () => ({ word: null, char: null })
	}
}));

const { default: Page } = await import('./+page.svelte');

const mock = h1Mock();
const session = { user: { id: 'u1' } };
const fakeLedger = (): Ledger => {
	const state = initialState({ curriculum: CURRICULUM, tz: 'Asia/Ho_Chi_Minh' });
	return {
		record: vi.fn(async () => []),
		state: () => state,
		subscribe: () => () => {},
		sync: vi.fn(async () => {}),
		pending: () => 0
	} as unknown as Ledger;
};
let target: HTMLDivElement | undefined;
let app: ReturnType<typeof mount> | undefined;

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

const settle = async () => {
	flushSync();
	await tick();
	await Promise.resolve();
	await Promise.resolve();
	flushSync();
};

const mountPage = async (mode: 'exam' | 'practice' = 'exam', opts: { signedIn?: boolean } = {}) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, {
		target,
		props: {
			data: {
				level: 1,
				mode,
				contentSha: 'sha1',
				mock,
				...(opts.signedIn ? { session } : {})
			}
		} as never
	});
	await settle();
	await vi.dynamicImportSettled();
	const root = target;
	const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s);
	const cta = () =>
		[...root.querySelectorAll<HTMLButtonElement>('button')].find(
			(b) =>
				!b.closest('[data-part=opts]') &&
				!b.closest('[data-part=listen]') &&
				!b.closest('[data-part=exit]')
		)!;
	const press = () => {
		cta().click();
		flushSync();
	};
	const choose = (i = 0) => {
		root.querySelectorAll<HTMLButtonElement>('[data-part=opts] button')[i].click();
		flushSync();
	};
	const answer = () => {
		choose();
		press();
		if (mode === 'practice') press();
	};
	const tap = (el: Element) => {
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
		flushSync();
	};
	const tapped = async (el: Element) => {
		tap(el);
		await vi.dynamicImportSettled();
		await settle();
	};
	return { root, q, cta, press, choose, answer, tap, tapped };
};

const seconds = (s: number) => {
	vi.advanceTimersByTime(s * 1000);
	flushSync();
};

const away = (s: number) => {
	vi.setSystemTime(Date.now() + s * 1000);
	document.dispatchEvent(new Event('visibilitychange'));
	flushSync();
};

beforeEach(() => {
	vi.useFakeTimers();
	vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
	hoisted.loaded = true;
	hoisted.loadError = false;
	sessionStorage.clear();
	hoisted.player.play.mockClear();
	hoisted.player.pause.mockClear();
	hoisted.ledger.mockReset();
	hoisted.ledger.mockResolvedValue(fakeLedger());
	hoisted.lookup.mockClear();
	hoisted.beforeNavigate.mockClear();
});

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	target = app = undefined;
	vi.useRealTimers();
	vi.restoreAllMocks();
	hoisted.player.play.mockImplementation(async () => true);
});

describe('mock runner page', () => {
	it('times out before a late answer is recorded', async () => {
		const { q, press, choose } = await mountPage();
		press();
		choose();
		vi.setSystemTime(Date.now() + 720_000);
		press();
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
		press();
		vi.setSystemTime(Date.now() + 1_200_000);
		choose();
		expect(text(q('[data-part=done] p'))).toBe('Bạn đã làm 0/40 câu.');
		expect(JSON.parse(sessionStorage.getItem(MOCK_RESULT)!).picks).toEqual(Array(40).fill(null));
	});

	it('times out before starting a late play', async () => {
		const { q, press } = await mountPage();
		press();
		vi.setSystemTime(Date.now() + 720_000);
		q<HTMLButtonElement>('[data-part=listen] button')!.click();
		await settle();
		expect(hoisted.player.play).not.toHaveBeenCalled();
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
	});

	it('recovers from a failed audio module load without spending a play', async () => {
		hoisted.loadError = true;
		const { q, press } = await mountPage();
		press();
		q<HTMLButtonElement>('[data-part=listen] button')!.click();
		await vi.dynamicImportSettled();
		await settle();
		expect(q('[data-part=play-failed]')).not.toBeNull();
		expect(text(q('[data-part=plays]'))).toBe('Còn 2 lượt nghe');
		hoisted.loadError = false;
		q<HTMLButtonElement>('[data-part=listen] button')!.click();
		await vi.dynamicImportSettled();
		await settle();
		expect(hoisted.player.play).toHaveBeenCalledTimes(1);
		expect(text(q('[data-part=plays]'))).toBe('Còn 1 lượt nghe');
	});

	it('Given_Exam_Then_IntroCopy_Count1200', async () => {
		const { q, cta } = await mountPage();
		expect(text(q('[data-part=intro] h2'))).toBe('Phần nghe');
		expect([...q('[data-part=intro]')!.querySelectorAll('p')].map(text)).toEqual([
			'20 câu · 12 phút · mỗi câu nghe tối đa 2 lần',
			'Thời gian chạy ngay khi bạn bấm bắt đầu.'
		]);
		expect(text(q('[data-part=count]'))).toBe('12:00');
		expect(q('[data-part=count]')!.hasAttribute('data-low')).toBe(false);
		expect(text(cta())).toBe('Bắt đầu phần nghe');
		expect(q('[data-seg]')!.querySelectorAll('i')).toHaveLength(40);
	});

	it('Given_ExamStart_When_1s_Then_1159', async () => {
		const { q, press } = await mountPage();
		seconds(3);
		expect(text(q('[data-part=count]'))).toBe('12:00');
		press();
		expect(text(q('p[data-part=ask]'))).toBe('Nghe · phần 1 · câu 1/40');
		seconds(1);
		expect(text(q('[data-part=count]'))).toBe('11:59');
	});

	it('Given_Exam_When_720s_Then_DocIntro', async () => {
		const { q, press, answer, root } = await mountPage();
		press();
		for (let i = 0; i < 7; i++) answer();
		seconds(720);
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
		expect(text(q('[data-part=intro] p'))).toBe('20 câu · 20 phút');
		expect(text(q('[data-part=count]'))).toBe('20:00');
		expect(root.querySelector('[role=dialog]')).toBeNull();
		expect(hoisted.player.pause).toHaveBeenCalled();
		const on = [...q('[data-seg]')!.querySelectorAll('i')].map((i) => i.dataset.on);
		expect(on.filter((v) => v === 'true')).toHaveLength(20);
	});

	it('Given_Exam_When_Left60_Then_DataLow', async () => {
		const { q, press } = await mountPage();
		press();
		seconds(659);
		expect(q('[data-part=count]')!.hasAttribute('data-low')).toBe(false);
		seconds(1);
		expect(text(q('[data-part=count]'))).toBe('01:00');
		expect(q('[data-part=count]')!.hasAttribute('data-low')).toBe(true);
	});

	it('Given_ExamNghe_When_Play2_Then_Disabled_SlowFalse', async () => {
		const { q, press, answer } = await mountPage();
		press();
		for (let i = 0; i < 5; i++) answer();
		const play = () => q<HTMLButtonElement>('[data-part=listen] button')!;
		expect(text(q('[data-part=plays]'))).toBe('Còn 2 lượt nghe');
		play().click();
		flushSync();
		expect(text(q('[data-part=plays]'))).toBe('Còn 1 lượt nghe');
		play().click();
		flushSync();
		expect(text(q('[data-part=plays]'))).toBe('Còn 0 lượt nghe');
		expect(play().disabled).toBe(true);
		play().click();
		expect(hoisted.player.play.mock.calls).toEqual([
			['mock/h1-mock-1/q06', { slow: false }],
			['mock/h1-mock-1/q06', { slow: false }]
		]);
	});

	it('Given_Exam_When_Away300s_Then_0700_On_Return', async () => {
		const { q, press } = await mountPage();
		press();
		away(300);
		expect(text(q('[data-part=count]'))).toBe('07:00');
		seconds(1);
		expect(text(q('[data-part=count]'))).toBe('06:59');
	});

	it('Given_Exam_When_TimersFrozen300s_Then_NextTickCatchesUp', async () => {
		const { q, press } = await mountPage();
		press();
		vi.setSystemTime(Date.now() + 300_000);
		seconds(1);
		expect(text(q('[data-part=count]'))).toBe('06:59');
	});

	it('Given_Exam_When_AwayPastDeadline_Then_DocIntroOnce', async () => {
		const { q, press } = await mountPage();
		press();
		away(900);
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
		expect(text(q('[data-part=count]'))).toBe('20:00');
		away(5);
		seconds(3);
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
		press();
		expect(text(q('[data-part=count]'))).toBe('20:00');
	});

	it('Given_ExamNghe_When_PlayFails_Then_NoPlayUsed_Message_CanAnswer', async () => {
		hoisted.player.play.mockImplementation(async () => false);
		const { q, press, answer, choose, cta } = await mountPage();
		press();
		for (let i = 0; i < 5; i++) answer();
		const play = () => q<HTMLButtonElement>('[data-part=listen] button')!;
		play().click();
		await settle();
		play().click();
		await settle();
		play().click();
		await settle();
		expect(hoisted.player.play).toHaveBeenCalledTimes(3);
		expect(text(q('[data-part=plays]'))).toBe('Còn 2 lượt nghe');
		expect(play().disabled).toBe(false);
		expect(text(q('[data-part=play-failed]'))).toBe(
			'Chưa phát được âm thanh. Kiểm tra mạng rồi thử lại, hoặc cứ chọn đáp án.'
		);
		choose();
		expect(cta().disabled).toBe(false);
		press();
		expect(text(q('p[data-part=ask]'))).toBe('Nghe · phần 2 · câu 7/40');
		expect(q('[data-part=play-failed]')).toBeNull();
	});

	it('Given_ExamNghe_When_PlayerNotLoaded_Then_NoPlayUsed_Message', async () => {
		hoisted.loaded = false;
		const { q, press, answer } = await mountPage();
		press();
		for (let i = 0; i < 5; i++) answer();
		const play = () => q<HTMLButtonElement>('[data-part=listen] button')!;
		play().click();
		await vi.dynamicImportSettled();
		await settle();
		play().click();
		await vi.dynamicImportSettled();
		await settle();
		expect(hoisted.player.play).not.toHaveBeenCalled();
		expect(text(q('[data-part=plays]'))).toBe('Còn 2 lượt nghe');
		expect(play().disabled).toBe(false);
		expect(q('[data-part=play-failed]')).not.toBeNull();
	});

	it('Given_ExamNghe_When_PlayOk_Then_NoMessage', async () => {
		const { q, press } = await mountPage();
		press();
		q<HTMLButtonElement>('[data-part=listen] button')!.click();
		await settle();
		expect(text(q('[data-part=plays]'))).toBe('Còn 1 lượt nghe');
		expect(q('[data-part=play-failed]')).toBeNull();
	});

	it('Given_Practice_Then_NoTimer_Intro0Of40_Item1Of40', async () => {
		const { q, press, root } = await mountPage('practice');
		expect(text(q('[data-part=intro] p'))).toBe(
			'20 câu · không giới hạn thời gian, xem đáp án sau mỗi câu'
		);
		expect(q('[data-part=intro]')!.querySelectorAll('p')).toHaveLength(1);
		expect(text(q('[data-part=count]'))).toBe('0/40');
		press();
		expect(text(q('[data-part=count]'))).toBe('1/40');
		seconds(3600);
		expect(text(q('[data-part=count]'))).toBe('1/40');
		expect(text(q('p[data-part=ask]'))).toBe('Nghe · phần 1 · câu 1/40');
		const play = q<HTMLButtonElement>('[data-part=listen] button')!;
		for (let i = 0; i < 5; i++) {
			play.click();
			flushSync();
		}
		expect(hoisted.player.play).toHaveBeenCalledTimes(5);
		expect(play.disabled).toBe(false);
		expect(text(root.querySelector('[data-part=plays]'))).toBe('Nghe lại bao nhiêu lần cũng được');
	});

	it('Given_PracticeDocIntro_Then_20Of40', async () => {
		const { q, press, answer } = await mountPage('practice');
		press();
		for (let i = 0; i < 20; i++) answer();
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
		expect(text(q('[data-part=count]'))).toBe('20/40');
		press();
		expect(text(q('[data-part=count]'))).toBe('21/40');
		expect(text(q('p[data-part=ask]'))).toBe('Đọc · phần 1 · câu 21/40');
	});

	it('Given_ExamItem20_Then_NopBai_Then_DocIntro', async () => {
		const { q, press, answer, choose, cta } = await mountPage();
		press();
		for (let i = 0; i < 19; i++) answer();
		choose();
		expect(text(cta())).toBe('Nộp bài');
		press();
		expect(text(q('[data-part=intro] h2'))).toBe('Phần đọc');
	});

	it('Given_Exam_When_40Answers_Then_Done_Handoff40_NoLedger', async () => {
		const { q, press, answer, root } = await mountPage();
		press();
		for (let i = 0; i < 20; i++) answer();
		press();
		for (let i = 0; i < 20; i++) answer();
		expect(text(q('[data-part=done] h2'))).toBe('Đã nộp bài');
		expect(text(q('[data-part=done] p'))).toBe('Bạn đã làm 40/40 câu.');
		const back = [...root.querySelectorAll('a')].find((a) => text(a) === 'Về Luyện tập');
		expect(back?.getAttribute('href')).toBe('/practice/skill?k=thi&lv=1');
		const stored = JSON.parse(sessionStorage.getItem(MOCK_RESULT)!);
		expect(stored).toMatchObject({
			mockId: 'h1-mock-1',
			level: 1,
			mode: 'exam',
			contentSha: 'sha1'
		});
		expect(stored.picks).toHaveLength(40);
		expect(stored.picks.every((p: string | null) => typeof p === 'string')).toBe(true);
		expect(hoisted.ledger).not.toHaveBeenCalled();
	});

	it('Given_StorageFailure_When_Submitting_Then_RetryKeepsAnswers', async () => {
		const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
			throw new DOMException('Storage full', 'QuotaExceededError');
		});
		const { q, press, answer } = await mountPage();
		press();
		for (let i = 0; i < 20; i++) answer();
		press();
		for (let i = 0; i < 20; i++) answer();
		expect(q('[data-part=done]')).toBeNull();
		expect(q('[data-part=save-failed]')).not.toBeNull();
		expect(sessionStorage.getItem(MOCK_RESULT)).toBeNull();
		press();
		expect(text(q('[data-part=done] h2'))).toBe('Đã nộp bài');
		const stored = JSON.parse(sessionStorage.getItem(MOCK_RESULT)!);
		expect(stored.picks).toHaveLength(40);
		expect(stored.picks.every((p: string | null) => typeof p === 'string')).toBe(true);
		expect(setItem).toHaveBeenCalledTimes(2);
	});

	it('Given_Practice_When_40Answers_Then_Done_Handoff40', async () => {
		const { q, press, answer } = await mountPage('practice');
		press();
		for (let i = 0; i < 20; i++) answer();
		press();
		for (let i = 0; i < 20; i++) answer();
		expect(text(q('[data-part=done] h2'))).toBe('Đã nộp bài');
		const stored = JSON.parse(sessionStorage.getItem(MOCK_RESULT)!);
		expect([stored.mode, stored.picks.length]).toEqual(['practice', 40]);
		expect(hoisted.ledger).not.toHaveBeenCalled();
	});

	it('Given_DocTimeout_Then_Done', async () => {
		const { q, press } = await mountPage();
		press();
		seconds(720);
		press();
		expect(text(q('[data-part=count]'))).toBe('20:00');
		seconds(1200);
		expect(text(q('[data-part=done] p'))).toBe('Bạn đã làm 0/40 câu.');
		const stored = JSON.parse(sessionStorage.getItem(MOCK_RESULT)!);
		expect(stored.picks).toEqual(Array(40).fill(null));
		seconds(5);
		expect(text(q('[data-part=done] h2'))).toBe('Đã nộp bài');
	});

	const dialog = () => document.querySelector('[role=dialog]');
	const keep = () => [...dialog()!.querySelectorAll('button')].find((b) => text(b) === 'Làm tiếp')!;
	const leave = () => [...dialog()!.querySelectorAll('a')].find((a) => text(a) === 'Bỏ bài thi')!;
	const escape = () => {
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		flushSync();
	};
	const nav = () => hoisted.beforeNavigate.mock.calls.at(-1)?.[0];
	const goBack = () => {
		const cancel = vi.fn();
		nav()({ type: 'goto', cancel });
		flushSync();
		return cancel;
	};
	const clickLink = (el: Element) => {
		document.addEventListener('click', (e) => e.preventDefault(), { once: true });
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		flushSync();
	};

	it('Given_ExamIntro_When_X_Then_SheetCopy', async () => {
		const { q } = await mountPage();
		const button = q('[data-part=exit]')!;
		expect(button.tagName).toBe('BUTTON');
		expect(button.getAttribute('aria-label')).toBe('Thoát bài thi');
		(button as HTMLButtonElement).click();
		flushSync();
		expect(text(dialog()!.querySelector('h2'))).toBe('Bỏ bài thi?');
		expect(text(dialog()!.querySelector('[data-part=exit-body]'))).toBe(
			'Bài làm sẽ không được lưu.'
		);
		expect(text(keep())).toBe('Làm tiếp');
		expect(text(leave())).toBe('Bỏ bài thi');
	});

	it('Given_ExamItem8_7Picks_When_Keep_Then_Item8_7Picks_PlaysSame', async () => {
		const { q, press, answer } = await mountPage();
		press();
		for (let i = 0; i < 7; i++) answer();
		seconds(40);
		const play = q<HTMLButtonElement>('[data-part=listen] button')!;
		play.click();
		flushSync();
		play.click();
		flushSync();
		const plays = text(q('[data-part=plays]'));
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		keep().click();
		flushSync();
		expect(text(q('p[data-part=ask]'))).toBe('Nghe · phần 2 · câu 8/40');
		expect(text(q('[data-part=count]'))).toBe('11:20');
		const on = [...q('[data-seg]')!.querySelectorAll('i')].filter((i) => i.dataset.on === 'true');
		expect(on).toHaveLength(7);
		expect(text(q('[data-part=plays]'))).toBe(plays);
	});

	it('Given_SheetOpen5s_Then_Clock_Minus5', async () => {
		const { q, press } = await mountPage();
		press();
		seconds(40);
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		seconds(5);
		keep().click();
		flushSync();
		expect(text(q('[data-part=count]'))).toBe('11:15');
	});

	it('Given_SheetOpen_When_Escape_Then_Closed', async () => {
		const { q } = await mountPage();
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		expect(dialog()).not.toBeNull();
		escape();
		await settle();
		expect(dialog()).toBeNull();
	});

	it('Given_SheetOpen_Then_LeaveHrefK2', async () => {
		const { q } = await mountPage();
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		expect(leave().getAttribute('href')).toBe('/practice/skill?k=thi&lv=1');
	});

	it('Given_Leave_When_Unmount_Then_NoHandoff_NoRecord_PauseCalled_NoTick', async () => {
		const { q } = await mountPage();
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		clickLink(leave());
		unmount(app!);
		app = undefined;
		expect(sessionStorage.getItem(MOCK_RESULT)).toBeNull();
		expect(hoisted.ledger.mock.calls).toHaveLength(0);
		expect(hoisted.player.pause).toHaveBeenCalled();
		seconds(5);
		expect(sessionStorage.getItem(MOCK_RESULT)).toBeNull();
	});

	it('Given_DocTimeoutWithSheetOpen_Then_Done_NoDialog', async () => {
		const { q, press } = await mountPage();
		press();
		seconds(720);
		press();
		seconds(40);
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		expect(dialog()).not.toBeNull();
		seconds(1200);
		expect(text(q('[data-part=done] h2'))).toBe('Đã nộp bài');
		await settle();
		expect(dialog()).toBeNull();
	});

	it('Given_Practice_When_X_Then_LinkNoSheet', async () => {
		const { q } = await mountPage('practice');
		const link = q('[data-part=exit]')!;
		expect(link.tagName).toBe('A');
		expect(link.getAttribute('href')).toBe('/practice/skill?k=thi&lv=1');
		clickLink(link);
		expect(dialog()).toBeNull();
	});

	it('Given_Done_Then_ExitIsLink', async () => {
		const { q, press, answer } = await mountPage();
		press();
		for (let i = 0; i < 20; i++) answer();
		press();
		for (let i = 0; i < 20; i++) answer();
		expect(q('[data-part=exit]')!.tagName).toBe('A');
	});

	it('Given_ExamPopstate_Then_Cancelled_SheetOpen_SameItem', async () => {
		const { q, press } = await mountPage();
		press();
		const cancel = goBack();
		expect(cancel).toHaveBeenCalled();
		expect(dialog()).not.toBeNull();
		expect(text(q('p[data-part=ask]'))).toBe('Nghe · phần 1 · câu 1/40');
	});

	it('Given_LeaveClicked_When_Navigate_Then_NotCancelled', async () => {
		const { q } = await mountPage();
		q<HTMLElement>('[data-part=exit]')!.click();
		flushSync();
		clickLink(leave());
		const cancel = goBack();
		expect(cancel).not.toHaveBeenCalled();
	});

	it('Given_PracticePopstate_Then_NotCancelled', async () => {
		const { press } = await mountPage('practice');
		press();
		const cancel = goBack();
		expect(cancel).not.toHaveBeenCalled();
	});

	it('Given_ExamLeaveType_Then_NotCancelled', async () => {
		await mountPage();
		const cancel = vi.fn();
		nav()({ type: 'leave', cancel });
		expect(cancel).not.toHaveBeenCalled();
	});

	it('Given_ExamDocTimeout_Then_ResultNavigationNotCancelled', async () => {
		const { press } = await mountPage();
		press();
		seconds(720);
		press();
		seconds(1200);
		const cancel = goBack();
		expect(cancel).not.toHaveBeenCalled();
	});

	it('Given_Unmount_Then_PausesClip', async () => {
		const { press } = await mountPage();
		press();
		hoisted.player.pause.mockClear();
		unmount(app!);
		app = undefined;
		expect(hoisted.player.pause).toHaveBeenCalled();
	});

	const docItem = async (mode: 'exam' | 'practice', opts: { signedIn?: boolean } = {}) => {
		const view = await mountPage(mode, opts);
		view.press();
		for (let i = 0; i < 20; i++) view.answer();
		view.press();
		return view;
	};

	it('Given_ExamItem21_Then_NoDataI_When_Tap_Then_NoDialog_LookupNotCalled', async () => {
		const { q, root, tapped } = await docItem('exam');
		const prompt = q('[data-part=prompt]')!;
		expect(text(prompt)).toBe('我在看书。');
		expect(prompt.querySelectorAll('[data-i]')).toHaveLength(0);
		await tapped(prompt);
		expect(root.querySelector('[role=dialog]')).toBeNull();
		expect(hoisted.lookup).not.toHaveBeenCalled();
	});

	it('Given_PracticeItem21_When_TapWo_Then_Lookup_h1mock1我在看书_0_Sheet', async () => {
		const { q, root, tapped } = await docItem('practice', { signedIn: true });
		const prompt = q('[data-part=prompt]')!;
		const wo = [...prompt.querySelectorAll<HTMLElement>('[data-i]')].find(
			(el) => el.textContent === '我'
		);
		expect(wo).toBeTruthy();
		await tapped(wo!);
		expect(hoisted.lookup).toHaveBeenCalledWith('h1-mock-1:我在看书。', 0);
		expect(root.querySelector('[role=dialog]')).not.toBeNull();
		expect(root.querySelector('[data-part="lookup-hanzi"]')?.textContent).toBe('我');
	});

	it('Given_PracticeNoSession_When_Tap_Then_NoDialog', async () => {
		const { q, root, tapped } = await docItem('practice');
		const prompt = q('[data-part=prompt]')!;
		const wo = prompt.querySelector<HTMLElement>('[data-i]');
		expect(wo).toBeTruthy();
		await tapped(wo!);
		expect(root.querySelector('[role=dialog]')).toBeNull();
	});

	it('Given_ExamAnsItem_When_TapOption_Then_Picked', async () => {
		const { q, press, answer, root } = await mountPage();
		press();
		for (let i = 0; i < 5; i++) answer();
		const opts = q('[data-part=opts]')!;
		expect(opts.getAttribute('data-kind')).toBe('text');
		const first = root.querySelector<HTMLButtonElement>('[data-part=opts] button')!;
		first.click();
		flushSync();
		expect(first.getAttribute('aria-pressed')).toBe('true');
	});
});
