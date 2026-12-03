import { flushSync, mount, tick, unmount } from 'svelte';
import { CURRICULUM, LESSONS, LEVELS } from '#lib/curriculum/index.js';
import { outlineNumbers } from '#lib/curriculum/numbers.js';
import type { Ledger } from '#lib/ledger/index.js';
import { initialState, type State } from '#lib/study/index.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Page from './+page.svelte';

const draft = LEVELS.find((o) => o.level === 1)
	?.topics.flatMap((t) => t.lessons)
	.find((l) => !LESSONS.some((x) => x.id === l.id))?.id;
const lastWritten = Math.max(...LESSONS.filter((l) => l.level === 1).map((l) => l.n));
const draftN = draft ? outlineNumbers(LEVELS).get(draft) : undefined;

const reference = (): State => {
	const state = initialState({ curriculum: CURRICULUM });
	state.lessons['h0-00'] = { unlocked: true, passed: true, done: [], best: 90 };
	state.lessons['h1-01'].unlocked = true;
	return state;
};

const next = (): State => {
	const state = reference();
	state.lessons['h1-01'] = { unlocked: true, passed: true, done: [], best: 85 };
	state.lessons['h1-02'].unlocked = true;
	return state;
};

const hoisted = vi.hoisted(() => ({
	load: vi.fn(),
	replace: vi.fn((url: string) => history.replaceState(null, '', url))
}));
let current: State = reference();
const listeners = new Set<(s: State) => void>();
const ledger = {
	state: () => current,
	subscribe: (fn: (s: State) => void) => (listeners.add(fn), () => listeners.delete(fn))
} as unknown as Ledger;
const publish = (s: State) => {
	current = s;
	for (const fn of listeners) fn(s);
};

vi.mock('#lib/learner/index.js', () => ({ learnerLedger: hoisted.load }));
vi.mock('$app/navigation', () => ({ replaceState: hoisted.replace }));

const level3 = (): State => {
	const state = reference();
	for (const id of ['h1-01', 'h1-02', 'h1-03', 'h1-04', 'h1-05', 'h2-01'])
		state.lessons[id] = { unlocked: true, passed: true, done: [] };
	state.lessons['h3-01'].unlocked = true;
	return state;
};

const placed = (): State => {
	const state = reference();
	for (const id of ['h1-01', 'h1-02', 'h1-03', 'h1-04', 'h1-05'])
		state.lessons[id] = { unlocked: true, passed: true, done: [] };
	state.lessons['h2-01'].unlocked = true;
	return state;
};

const hsk1AllPassed = (): State => {
	const state = placed();
	for (const l of LESSONS.filter((x) => x.level === 1))
		state.lessons[l.id] = { unlocked: true, passed: true, done: [] };
	return state;
};

const originalMatchMedia = window.matchMedia;
const originalInto = Element.prototype.scrollIntoView;

const at = (hash: string) => history.replaceState(null, '', `${location.pathname}${hash}`);

const session = { user: { id: 'u1' } };
let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;

const settle = async () => {
	flushSync();
	await tick();
	await Promise.resolve();
	flushSync();
};

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

const mountPage = async (data: { session: typeof session | null } = { session }) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, { target, props: { data } as never }) as Record<string, unknown>;
	await settle();
	const one = (s: string) => target!.querySelector(s);
	const all = (s: string) => [...target!.querySelectorAll(s)];
	const row = (id: string) => one(`[data-part=level-row][data-id="${id}"]`);
	return {
		one,
		all,
		sum: () => text(one('[data-part=roadmap-sum]')),
		cells: () => all('[data-part=level-cell]'),
		cardTitle: () => text(one('[data-part=now-title]')),
		cardLine: () => text(one('[data-part=now-line]')),
		open: () => all('[data-part=topic][open] [data-part=topic-title]').map(text),
		rowTitle: (id: string) => text(row(id)?.querySelector('[data-part=level-title]')),
		rowNote: (id: string) => text(row(id)?.querySelector('[data-part=level-note]')),
		toast: () => text(document.querySelector('[role=status] span')),
		tabs: () => all('[role=tab]') as HTMLButtonElement[],
		tracks: () => all('[data-part=track]') as HTMLDetailsElement[],
		chip: () => {
			const el = one('[data-part=jump]') as HTMLButtonElement | null;
			return el && !el.inert ? text(el) : null;
		},
		row
	};
};

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
	listeners.clear();
	hoisted.load.mockReset();
	hoisted.replace.mockClear();
	at('');
	window.matchMedia = originalMatchMedia;
	Element.prototype.scrollIntoView = originalInto;
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	current = reference();
});

describe('/roadmap', () => {
	it('Given_ReferenceLearner_When_Open_Then_HeaderText', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.sum()).toBe('HSK 1 · 0/40 bài · 300 từ mới');
	});

	it('Given_ReferenceLearner_When_Open_Then_StripCells1to5With4Locks', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		const cells = page.cells();
		expect(cells.map((c) => text(c.querySelector('b')))).toEqual(['1', '2', '3', '4', '5']);
		expect(cells.map((c) => c.querySelector('use[href="#i-fill-lock-simple"]') !== null)).toEqual([
			false,
			true,
			true,
			true,
			true
		]);
		expect(cells.map((c) => c.tagName)).toEqual(Array(5).fill('BUTTON'));
		expect(cells.map((c) => c.getAttribute('aria-pressed'))).toEqual([
			'true',
			'false',
			'false',
			'false',
			'false'
		]);
		expect(page.one('[data-part=level-strip]')!.querySelectorAll('.bg-lantern-red')).toHaveLength(
			0
		);
	});

	it('Given_ReferenceLearner_When_Open_Then_CardTextsAndOneRedLinkToH101', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.cardTitle()).toBe('Bài 1 · Xin chào 你好');
		expect(page.cardLine()).toBe('Phần 1 · cần 80% bài kiểm tra để mở Bài 2');
		const red = page.all('.bg-lantern-red');
		expect(red).toHaveLength(1);
		expect(red[0].tagName).toBe('A');
		expect(red[0].getAttribute('href')).toBe('/lesson/h1-01');
		expect(text(red[0])).toBe('Tiếp tục Bài 1');
	});

	it('Given_ReferenceLearner_When_Open_Then_OnlyChuDe1Open', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.open()).toEqual(['Chủ đề 1 · Chào hỏi']);
		const titles = page.all('[data-part=topic-title]').map(text);
		expect(titles.slice(0, 3)).toEqual(['Khởi đầu', 'Chủ đề 1 · Chào hỏi', 'Chủ đề 2 · Gia đình']);
		expect(titles).toHaveLength(11);
		expect(titles.at(-1)).toBe('Cuối cấp');
		expect(text(page.all('[data-part=topic-count]')[0])).toBe('1/1');
	});

	it('Given_ReferenceLearner_When_Open_Then_RowNotesBai0Bai1Bai2', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.rowTitle('h1-01')).toBe('Bài 1 · Xin chào 你好');
		expect(page.rowNote('h1-01')).toBe('Đang học · phần 1');
		expect(page.rowNote('h1-02')).toBe('Mở khi qua Bài 1');
		expect(page.row('h1-02')!.querySelector('use[href="#i-fill-lock-simple"]')).not.toBeNull();
		expect(page.rowNote('h0-00')).toBe('Đã xong · điểm cao nhất 90%');
		expect(page.row('h0-00')!.querySelector('use[href="#i-bold-check"]')).not.toBeNull();
		expect(page.row('h1-01')!.querySelector('a')!.getAttribute('href')).toBe('/lesson/h1-01');
		expect(page.row('h0-00')!.querySelector('a')!.getAttribute('href')).toBe('/lesson/h0-00');
	});

	it('Given_PassedWithoutBest_When_Render_Then_DoneOnly', async () => {
		// Arrange
		current = reference();
		delete current.lessons['h0-00'].best;
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.rowNote('h0-00')).toBe('Đã xong');
	});

	it('Given_OpenRow_When_Render_Then_LinkWithNoNote', async () => {
		// Arrange
		current = reference();
		current.lessons['h1-03'].unlocked = true;
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.row('h1-03')!.getAttribute('data-status')).toBe('open');
		expect(page.row('h1-03')!.querySelector('a')!.getAttribute('href')).toBe('/lesson/h1-03');
		expect(page.rowNote('h1-03')).toBeUndefined();
	});

	it('Given_LockedRow_When_Render_Then_ButtonNoAnchor', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		const locked = page.all('[data-part=level-row][data-status=locked]');
		expect(locked.length).toBeGreaterThan(0);
		expect(locked.every((r) => r.querySelector('a') === null)).toBe(true);
		const buttons = locked.map((r) => r.querySelector('button[data-part=level-row-btn]'));
		expect(buttons.every((b) => b?.getAttribute('type') === 'button')).toBe(true);
		expect(page.row('h1-02')!.querySelector('use[href="#i-regular-caret-right"]')).not.toBeNull();
	});

	it('Given_ReferenceLearner_When_TapBai2_Then_ToastAndNoNavigation', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const href = location.href;

		// Act
		page.row('h1-02')!.querySelector<HTMLButtonElement>('button')!.click();
		flushSync();

		// Assert
		expect(page.toast()).toBe('Qua Bài 1 để mở Bài 2');
		expect(location.href).toBe(href);
	});

	it.skipIf(!draft)('Given_ReferenceLearner_When_TapDraftRow_Then_DraftToastAndNote', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		page.row(draft!)!.querySelector<HTMLButtonElement>('button')!.click();
		flushSync();

		// Assert
		expect(page.toast()).toBe(`Bài ${draftN} đang được soạn.`);
		expect(page.rowNote(draft!)).toBe('Đang soạn');
	});

	it('Given_ReferenceLearner_When_OpenCuoiCap_Then_ThiThuHsk1Row', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const exams = page.one('[data-part=exams]')!;

		// Act
		exams.querySelector('summary')!.click();
		flushSync();
		const rows = [...exams.querySelectorAll('[data-part=exam-row]')];
		rows[0].querySelector<HTMLButtonElement>('button')!.click();
		flushSync();

		// Assert
		expect(exams.hasAttribute('open')).toBe(true);
		expect(text(exams.querySelector('[data-part=topic-title]'))).toBe('Cuối cấp');
		expect(text(exams.querySelector('[data-part=topic-count]'))).toBe('0/1');
		expect(rows.map((r) => text(r.querySelector('[data-part=exam-title]')))).toEqual([
			'Thi thử HSK 1'
		]);
		expect(text(rows[0].querySelector('[data-part=exam-note]'))).toBe(
			`nghe · đọc · viết · mở khi qua Bài ${lastWritten}`
		);
		expect(exams.querySelector('[data-part=exam-end]')).toBeNull();
		expect(page.toast()).toBe(`Qua Bài ${lastWritten} để mở thi thử HSK 1`);
	});

	it('Given_LockedHsk1_When_OpenCuoiCap_Then_SubMoKhiQuaBai', async () => {
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const row = page.one('[data-part=exams] [data-part=exam-row]')!;
		expect(row.getAttribute('data-status')).toBe('locked');
		expect(text(row.querySelector('[data-part=exam-note]'))).toBe(
			`nghe · đọc · viết · mở khi qua Bài ${lastWritten}`
		);
	});

	it('Given_Level2_When_OpenCuoiCap_Then_SubMoKhiDoHsk1', async () => {
		at('#lv2');
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const row = page.one('[data-part=exams] [data-part=exam-row]')!;
		row.querySelector<HTMLButtonElement>('button')!.click();
		flushSync();
		expect(row.getAttribute('data-status')).toBe('after');
		expect(text(row.querySelector('[data-part=exam-note]'))).toBe('mở khi đỗ thi thử HSK 1');
		expect(page.toast()).toBe('mở khi đỗ thi thử HSK 1');
		expect(row.querySelector('a')).toBeNull();
	});

	it('Given_OpenHsk1Mock_When_Render_Then_LinkToKThi', async () => {
		current = hsk1AllPassed();
		at('#lv1');
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const row = page.one('[data-part=exams] [data-part=exam-row]')!;
		expect(row.getAttribute('data-status')).toBe('open');
		expect(row.querySelector('button')).toBeNull();
		expect(row.querySelector('[data-part=exam-link]')?.getAttribute('href')).toBe(
			'/practice/skill?k=thi&lv=1'
		);
		expect(text(row.querySelector('[data-part=exam-note]'))).toBe('nghe · đọc · viết');
	});

	it('Given_NextStatePublished_When_Render_Then_TextsUpdate', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		publish(next());
		flushSync();

		// Assert
		expect(page.sum()).toBe('HSK 1 · 1/40 bài · 300 từ mới');
		expect(page.rowNote('h1-01')).toBe('Đã xong · điểm cao nhất 85%');
		const bai2 = LESSONS.find((l) => l.id === 'h1-02')!;
		expect(page.cardTitle()).toBe(`Bài 2 · ${bai2.title} ${bai2.titleHanzi}`);
		expect(page.rowNote('h1-03')).toBe('Mở khi qua Bài 2');
	});

	it('Given_PlacedHsk2_When_Open_Then_Hsk2Outline', async () => {
		// Arrange
		current = reference();
		for (const id of ['h1-01', 'h1-02', 'h1-03', 'h1-04', 'h1-05'])
			current.lessons[id] = { unlocked: true, passed: true, done: [] };
		current.lessons['h2-01'].unlocked = true;
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.sum()).toBe('HSK 2 · 0/27 bài · 500 từ mới');
		expect(page.one('[data-part=drafting]')).toBeNull();
		expect(page.one('[data-part=lock-note]')).toBeNull();
		expect(page.cardTitle()).toBe('Bài 41 · Mấy giờ bạn dậy? 你几点起床');
		expect(page.open()).toEqual(['Chủ đề 1 · Thói quen hằng ngày']);
	});

	it('Given_ReferenceLearner_When_TapCell2_Then_Hsk2BrowseInPlace', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
		const y = window.scrollY;

		// Act
		(page.cells()[1] as HTMLButtonElement).click();
		flushSync();

		// Assert
		expect(page.sum()).toBe('HSK 2 · 0/27 bài · 500 từ mới');
		expect(text(page.one('[data-part=lock-note]'))).toBe(
			'Mở khi học xong HSK 1. Xem trước các bài bên dưới.'
		);
		expect(page.one('[data-part=now-card]')).toBeNull();
		expect(page.open()).toEqual(['Chủ đề 1 · Thói quen hằng ngày']);
		expect(page.cells().map((c) => c.getAttribute('aria-pressed'))).toEqual([
			'false',
			'true',
			'false',
			'false',
			'false'
		]);
		expect(page.rowNote('h2-01')).toBe('Mở khi học xong HSK 1');
		expect(scroll).not.toHaveBeenCalled();
		expect(window.scrollY).toBe(y);
		expect(hoisted.replace).toHaveBeenCalledWith('/roadmap#lv2', {});
		expect(location.hash).toBe('#lv2');
		scroll.mockRestore();
	});

	it('Given_HashLv3_When_Open_Then_Hsk3AndCell3Pressed', async () => {
		// Arrange
		at('#lv3');
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.sum()).toBe('HSK 3 · 0/26 bài · 1000 từ mới');
		expect(page.cells().map((c) => c.getAttribute('aria-pressed'))).toEqual([
			'false',
			'false',
			'true',
			'false',
			'false'
		]);
		expect(page.one('[data-part=lock-note]')).not.toBeNull();
		expect(page.one('[data-part=now-card]')).toBeNull();
		expect(hoisted.replace).not.toHaveBeenCalled();
	});

	it.each(['#lv0', '#lv9', '#x'])('Given_BadHash_%s_When_Open_Then_Hsk1', async (hash) => {
		// Arrange
		at(hash);
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.sum()).toBe('HSK 1 · 0/40 bài · 300 từ mới');
		expect(location.hash).toBe(hash);
		expect(hoisted.replace).not.toHaveBeenCalled();
	});

	it('Given_Open_When_HashChangesToLv4_Then_Hsk4', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		at('#lv4');
		window.dispatchEvent(new HashChangeEvent('hashchange'));
		flushSync();

		// Assert
		expect(page.sum()).toBe('HSK 4 · 0/22 bài · 1200 từ mới');
		expect(page.cells()[3].getAttribute('aria-pressed')).toBe('true');
	});

	it('Given_Hsk2Shown_When_TapBai1_Then_LevelToast', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		(page.cells()[1] as HTMLButtonElement).click();
		flushSync();

		// Act
		page.row('h2-01')!.querySelector<HTMLButtonElement>('button')!.click();
		flushSync();

		// Assert
		expect(page.toast()).toBe('Học xong HSK 1 để mở HSK 2');
	});

	it('Given_Hsk2Shown_When_StatePublished_Then_StaysHsk2', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		(page.cells()[1] as HTMLButtonElement).click();
		flushSync();

		// Act
		publish(next());
		flushSync();

		// Assert
		expect(page.sum()).toBe('HSK 2 · 0/27 bài · 500 từ mới');
		expect(page.cells()[1].getAttribute('aria-pressed')).toBe('true');
	});

	it('Given_ReferenceLearner_When_TapCell3OpenCuoiCap_Then_VietNoiAndNote', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		(page.cells()[2] as HTMLButtonElement).click();
		flushSync();
		const exams = page.one('[data-part=exams]')!;
		exams.querySelector('summary')!.click();
		flushSync();

		// Assert
		const rows = [...exams.querySelectorAll('[data-part=exam-row]')];
		expect(text(exams.querySelector('[data-part=topic-count]'))).toBe('0/2');
		expect(rows.map((r) => text(r.querySelector('[data-part=exam-title]')))).toEqual([
			'Thi thử HSK 3 · Viết',
			'Thi thử HSK 3 · Nói'
		]);
		expect(rows.map((r) => text(r.querySelector('[data-part=exam-note]')))).toEqual([
			'nghe · đọc · viết · mở khi qua Bài 68',
			'nhắc lại · tả tranh · trả lời câu hỏi · mở khi qua Bài 68'
		]);
		expect(rows.map((r) => r.querySelector('use')?.getAttribute('href'))).toEqual([
			'#i-regular-diploma',
			'#i-regular-microphone'
		]);
		expect(text(exams.querySelector('[data-part=exam-end]'))).toBe(
			'Từ HSK 3, đỗ cấp cần đỗ cả phần Viết và phần Nói.'
		);
	});

	it('Given_ShownCell_When_Tap_Then_NoChange', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const before = target!.innerHTML;

		// Act
		(page.cells()[0] as HTMLButtonElement).click();
		flushSync();

		// Assert
		expect(target!.innerHTML).toBe(before);
	});

	it('Given_Toast_When_SameRowRetappedAt2000_Then_ShownUntil4200', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		const tap = () => {
			page.row('h1-02')!.querySelector<HTMLButtonElement>('button')!.click();
			flushSync();
		};

		// Act
		tap();
		vi.advanceTimersByTime(2000);
		tap();
		vi.advanceTimersByTime(2100);
		const at4100 = page.toast();
		vi.advanceTimersByTime(100);
		flushSync();
		await Promise.resolve();
		flushSync();
		vi.useRealTimers();

		// Assert
		expect(at4100).toBe('Qua Bài 1 để mở Bài 2');
		expect(document.querySelector('[role=status]')).toBeNull();
	});

	it('Given_ReferenceLearner_When_TapChuyenDe_Then_TracksHashNoStrip', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

		// Act
		page.tabs()[1].click();
		flushSync();

		// Assert
		expect(hoisted.replace).toHaveBeenCalledWith('/roadmap#tracks', {});
		expect(scroll).toHaveBeenCalledWith({ top: 0 });
		expect(page.tabs().map((t) => [text(t), t.getAttribute('aria-selected')])).toEqual([
			['HSK', 'false'],
			['Chuyên đề', 'true']
		]);
		expect(page.one('[data-part=level-strip]')).toBeNull();
		expect(page.one('[data-part=now-card]')).toBeNull();
		expect(page.one('[data-part=topic-groups]')).toBeNull();
		expect(page.tracks()).toHaveLength(5);
		expect(page.tracks().some((t) => t.open)).toBe(false);
		expect(page.sum()).toBe('5 chuyên đề · 0 đã mở · học song song với HSK');
		expect(text(page.tracks()[0].querySelector('[data-part=track-need]'))).toBe(
			'Cần HSK 2 · 8 bài'
		);
		expect(page.tracks()[0].querySelector('[data-part=track-need] use')?.getAttribute('href')).toBe(
			'#i-fill-lock-simple'
		);
		expect(text(page.tracks()[0].querySelector('[data-part=track-title]'))).toBe('Du lịch 旅游');
		expect(page.tracks()[0].querySelector('[data-part=track-icon] use')?.getAttribute('href')).toBe(
			'#i-fill-suitcase'
		);
		scroll.mockRestore();
	});

	it('Given_Tracks_When_TapHsk_Then_Lv1AndStrip', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
		page.tabs()[1].click();
		flushSync();

		// Act
		page.tabs()[0].click();
		flushSync();

		// Assert
		expect(hoisted.replace).toHaveBeenLastCalledWith('/roadmap#lv1', {});
		expect(page.one('[data-part=level-strip]')).not.toBeNull();
		expect(page.tracks()).toHaveLength(0);
		expect(page.sum()).toBe('HSK 1 · 0/40 bài · 300 từ mới');
		scroll.mockRestore();
	});

	it('Given_HashTracks_When_Open_Then_TracksMode', async () => {
		// Arrange
		at('#tracks');
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.tabs()[1].getAttribute('aria-selected')).toBe('true');
		expect(page.one('[data-part=level-strip]')).toBeNull();
		expect(page.tracks()).toHaveLength(5);
	});

	it('Given_Tracks_When_TapDuLichBai1_Then_LockToast', async () => {
		// Arrange
		at('#tracks');
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const du = page.tracks()[0];
		du.querySelector('summary')!.click();
		flushSync();

		// Act
		du.querySelector<HTMLButtonElement>('[data-part=track-row] button')!.click();
		flushSync();

		// Assert
		expect(du.open).toBe(true);
		expect(
			[...du.querySelectorAll('[data-part=track-row] [data-part=level-title]')].map(text)
		).toEqual([
			'Bài 1 · Ở sân bay',
			'Bài 2 · Nhận phòng khách sạn',
			'Bài 3 · Hỏi đường',
			'Bài 4 · Gọi món đặc sản',
			'Bài 5 · Mua vé tham quan',
			'Bài 6 · Gặp sự cố',
			'Bài 7 · Mặc cả ở chợ',
			'Bài 8 · Chụp ảnh giúp tôi'
		]);
		expect(page.toast()).toBe('Học xong HSK 2 để mở Du lịch');
		expect(location.hash).toBe('#tracks');
	});

	it('Given_Level3Learner_When_TapDuLichBai1_Then_SoonToast', async () => {
		// Arrange
		at('#tracks');
		current = level3();
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		page.tracks()[0].querySelector<HTMLButtonElement>('[data-part=track-row] button')!.click();
		flushSync();

		// Assert
		expect(page.sum()).toBe('5 chuyên đề · 2 đã mở · học song song với HSK');
		expect(text(page.tracks()[0].querySelector('[data-part=track-need]'))).toBe(
			'Cần HSK 2 · 8 bài'
		);
		expect(page.tracks()[0].querySelector('[data-part=track-need] use')).toBeNull();
		expect(page.toast()).toBe('Chuyên đề Du lịch sắp ra mắt.');
	});

	it('Given_SelectedTab_When_Tap_Then_NoReplace', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

		// Act
		page.tabs()[0].click();
		flushSync();

		// Assert
		expect(hoisted.replace).not.toHaveBeenCalled();
		expect(scroll).not.toHaveBeenCalled();
		scroll.mockRestore();
	});

	it('Given_HashLv3_When_Open_Then_ChipBai1', async () => {
		// Arrange
		at('#lv3');
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.chip()).toBe('Bài 1 đang học');
		expect(page.one('[data-part=jump]')!.hasAttribute('aria-label')).toBe(false);
		expect(page.one('[data-part=jump] use')?.getAttribute('href')).toBe('#i-regular-target');
	});

	it('Given_Lv1AtTop_When_Open_Then_NoChip', async () => {
		// Arrange
		at('#lv1');
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.chip()).toBeNull();
	});

	it('Given_HashLv3_When_TapChip_Then_Lv1AndScrollCentre', async () => {
		// Arrange
		at('#lv3');
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const into = vi.fn();
		Element.prototype.scrollIntoView = into;
		window.matchMedia = ((media: string) => ({ matches: false, media })) as typeof matchMedia;

		// Act
		(page.one('[data-part=jump]') as HTMLButtonElement).click();
		await settle();

		// Assert
		expect(hoisted.replace).toHaveBeenCalledWith('/roadmap#lv1', {});
		expect(page.sum()).toBe('HSK 1 · 0/40 bài · 300 từ mới');
		expect(into).toHaveBeenCalledTimes(1);
		expect(into.mock.contexts[0]).toBe(page.row('h1-01'));
		expect(into).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
		expect(page.row('h1-01')!.closest('details')!.open).toBe(true);
	});

	it('Given_ReducedMotion_When_TapChip_Then_AutoScroll', async () => {
		// Arrange
		at('#lv3');
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();
		const into = vi.fn();
		Element.prototype.scrollIntoView = into;
		window.matchMedia = ((media: string) => ({ matches: true, media })) as typeof matchMedia;

		// Act
		(page.one('[data-part=jump]') as HTMLButtonElement).click();
		await settle();

		// Assert
		expect(into).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
	});

	it('Given_Tracks_When_Open_Then_Chip', async () => {
		// Arrange
		at('#tracks');
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.chip()).toBe('Bài 1 đang học');
	});

	it('Given_StubbedIoOffscreen_When_Lv1_Then_Chip', async () => {
		// Arrange
		const observed: Element[] = [];
		vi.stubGlobal(
			'IntersectionObserver',
			class {
				constructor(private cb: IntersectionObserverCallback) {}
				observe(el: Element) {
					observed.push(el);
					this.cb(
						[{ target: el, isIntersecting: false } as unknown as IntersectionObserverEntry],
						this as unknown as IntersectionObserver
					);
				}
				disconnect() {}
			}
		);
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();
		flushSync();

		// Assert
		expect(observed).toContain(page.one('[data-part=now-card]'));
		expect(observed).toContain(page.row('h1-01'));
		expect(page.chip()).toBe('Bài 1 đang học');
	});

	it('Given_PlacedHsk2_When_HashLv1_Then_ChipBai41', async () => {
		// Arrange
		at('#lv1');
		current = placed();
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.chip()).toBe('Bài 41 đang học');
	});

	it('Given_AllPassed_When_Lv2_Then_NoChip', async () => {
		// Arrange
		at('#lv2');
		current = initialState({ curriculum: CURRICULUM });
		for (const l of CURRICULUM.lessons)
			current.lessons[l.id] = { unlocked: true, passed: true, done: [] };
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage();

		// Assert
		expect(page.chip()).toBeNull();
	});

	it('Given_PlacedHsk2_When_TapH202_Then_DraftToastBai42', async () => {
		// Arrange
		current = placed();
		hoisted.load.mockResolvedValue(ledger);
		const page = await mountPage();

		// Act
		page.row('h2-02')!.querySelector<HTMLButtonElement>('button')!.click();
		flushSync();

		// Assert
		expect(page.cardLine()).toContain('để mở Bài 42');
		expect(text(page.one('[data-part=now-card] a'))).toBe('Tiếp tục Bài 41');
		expect(page.rowNote('h2-02')).toBe('Đang soạn');
		expect(page.toast()).toBe('Bài 42 đang được soạn.');
	});

	it('Given_NoSession_When_Open_Then_OnlyTitle', async () => {
		// Arrange
		hoisted.load.mockResolvedValue(ledger);

		// Act
		const page = await mountPage({ session: null });

		// Assert
		expect(text(page.one('h1'))).toBe('Lộ trình');
		expect(page.one('[data-part=level-strip]')).toBeNull();
		expect(hoisted.load).not.toHaveBeenCalled();
	});

	it('Given_RejectingLedger_When_Open_Then_OnlyTitle', async () => {
		// Arrange
		hoisted.load.mockRejectedValue(new Error('idb'));

		// Act
		const page = await mountPage();

		// Assert
		expect(text(page.one('h1'))).toBe('Lộ trình');
		expect(page.one('[data-part=level-strip]')).toBeNull();
	});
});
