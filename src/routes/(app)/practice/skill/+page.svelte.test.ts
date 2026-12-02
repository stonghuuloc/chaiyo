import { flushSync, mount, tick, unmount } from 'svelte';
import type { Ledger } from '#lib/ledger/index.js';
import { apply, initialState, type State } from '#lib/study/index.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SKILL_KEYS, type SkillKey } from './skills';

vi.mock('$app/paths', () => ({
	resolve: (id: string, params?: Record<string, string>) =>
		id === '/(app)/(tabs)/practice'
			? '/practice'
			: id.replace('/(app)', '').replace('[level]', params?.level ?? '[level]')
}));

const hoisted = vi.hoisted(() => ({ load: vi.fn(), invoke: vi.fn() }));
vi.mock('#lib/learner/index.js', () => ({ learnerLedger: hoisted.load }));
vi.mock('#lib/supabase.js', () => ({ supabase: { functions: { invoke: hoisted.invoke } } }));

const { default: Page } = await import('./+page.svelte');

const curriculum = {
	lessons: [
		{ id: 'a', level: 1, sections: [], words: [] },
		{ id: 'b', level: 2, sections: [], words: [] },
		{ id: 'c', level: 3, sections: [], words: [] }
	]
};
const answered = (state: State, lesson: string, correct: boolean): State => ({
	...state,
	runs: {
		...state.runs,
		[`g-${lesson}`]: {
			step: { kind: 'gate', lesson, run: `g-${lesson}`, of: 10 },
			answers: { q1: correct }
		}
	}
});
const atLevel = (level: 1 | 2 | 3): State => {
	const state = initialState({ curriculum });
	if (level >= 2) state.lessons.b.unlocked = true;
	if (level >= 3) state.lessons.c.unlocked = true;
	return level >= 2 ? answered(state, 'b', true) : state;
};
const hsk3 = () => answered(atLevel(3), 'c', true);

let current: State = atLevel(1);
const listeners = new Set<(s: State) => void>();
const ledger = {
	state: () => current,
	subscribe: (fn: (s: State) => void) => (listeners.add(fn), () => listeners.delete(fn))
} as unknown as Ledger;
const publish = (s: State) => {
	current = s;
	for (const fn of listeners) fn(s);
};

const session = { user: { id: 'u1' } };
const SIGNIN = 'Đăng nhập và có mạng để app chấm bài.';

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;

afterEach(() => {
	listeners.clear();
	hoisted.load.mockReset();
	hoisted.invoke.mockReset();
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
});

const mountPage = (k: SkillKey) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, { target, props: { data: { k } } as never }) as Record<string, unknown>;
	flushSync();
	return target;
};

const settle = async () => {
	flushSync();
	await tick();
	await Promise.resolve();
	flushSync();
};

const mountWithSession = async (k: SkillKey) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, { target, props: { data: { k, session } } as never }) as Record<
		string,
		unknown
	>;
	await settle();
	return target;
};

const mountThi = async (lv?: number, withSession = true) => {
	target = document.createElement('div');
	document.body.append(target);
	const data = withSession ? { k: 'thi', lv, session } : { k: 'thi', lv };
	app = mount(Page, { target, props: { data } as never }) as Record<string, unknown>;
	await settle();
	return target;
};

const notes = (root: HTMLElement) => [...root.querySelectorAll('[data-part="demo-note"]')];
const backLink = (root: HTMLElement) =>
	[...root.querySelectorAll('a')].find((a) => a.textContent?.trim() === 'Về Luyện tập')!;
const reds = (root: HTMLElement) =>
	root.querySelectorAll('a.bg-lantern-red, button.bg-lantern-red');

const hsk1Open = (): State => {
	const state = atLevel(1);
	state.lessons.a.passed = true;
	return state;
};

const withExam = (state: State, total: string, mode: 'exam' | 'practice' = 'exam'): State =>
	apply(
		state,
		{
			id: `m-${total}-${mode}`,
			at: '2026-12-01T00:00:00Z',
			questionId: 'h1-mock-1',
			contentSha: 's',
			correct: null,
			ms: 0,
			answer: total,
			step: { kind: 'mock', level: 1, mode }
		},
		new Date('2026-12-01T00:00:00Z')
	).state;

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

describe('practice skill entry', () => {
	it.each(SKILL_KEYS)('Given_EachK_%s_When_Render_Then_H1_ThreeLi_OneSample_BackLink', (k) => {
		// Arrange
		const titles = {
			noi: 'Đọc to, app chấm phát âm',
			doan: 'Viết câu, rồi viết đoạn ngắn',
			thi: 'Thi thử HSK 1, như thi thật'
		};

		// Act
		const root = mountPage(k);

		// Assert
		const h1s = root.querySelectorAll('h1');
		expect(h1s).toHaveLength(1);
		expect(h1s[0].textContent).toBe(titles[k]);
		expect(root.querySelectorAll('ol > li')).toHaveLength(3);
		expect(root.querySelectorAll('[data-part="sample"]')).toHaveLength(1);
		expect(root.querySelectorAll('[data-part="sample"] [lang="zh"]')).toHaveLength(1);
		const back = [...root.querySelectorAll('a')].filter(
			(a) => a.textContent?.trim() === 'Về Luyện tập'
		);
		expect(back).toHaveLength(1);
		expect(back[0].getAttribute('href')).toBe('/practice');
	});

	it.each(SKILL_KEYS)('Given_EachK_%s_Then_NoButtonInputMediaNorStart', (k) => {
		// Arrange
		// Act
		const root = mountPage(k);
		// Assert
		expect(root.querySelectorAll('button, input, audio, video')).toHaveLength(0);
		expect(root.textContent).not.toContain('Bắt đầu');
	});

	it.each(SKILL_KEYS)('Given_EachK_%s_Then_NoScorePattern', (k) => {
		// Arrange
		// Act
		const root = mountPage(k);
		// Assert
		expect(root.textContent).not.toMatch(/\d+\/\d+/);
		expect(root.querySelectorAll('[data-part="score"]')).toHaveLength(0);
	});

	it.each([
		['noi', SIGNIN],
		['doan', SIGNIN],
		['thi', 'Chưa có đề trong bản demo.']
	] as const)('Given_EachK_%s_Then_OneDashedNoteWithLiteral', (k, note) => {
		// Arrange
		// Act
		const root = mountPage(k);
		// Assert
		const notes = root.querySelectorAll('[data-part="demo-note"]');
		expect(notes).toHaveLength(1);
		expect(notes[0].textContent).toBe(note);
		expect(notes[0].classList.contains('border-dashed')).toBe(true);
	});

	it('Given_ThiAndLv1_Then_NoModePicker', () => {
		// Arrange
		const root = mountPage('thi');
		// Act
		const picker = root.querySelectorAll('[role="group"], [aria-pressed], button');
		// Assert
		expect(picker).toHaveLength(0);
	});

	it('Given_DoanSessionHsk1_Then_OneDashedNoteAc3Literal', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		const found = notes(root);
		expect(found).toHaveLength(1);
		expect(found[0].textContent).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 1.');
		expect(found[0].classList.contains('border-dashed')).toBe(true);
	});

	it('Given_DoanHsk2_When_PublishHsk3_Then_NoNote', async () => {
		// Arrange
		current = atLevel(2);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountWithSession('doan');
		expect(notes(root)[0].textContent).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 2.');
		// Act
		publish(hsk3());
		await settle();
		// Assert
		expect(notes(root)).toHaveLength(0);
	});

	it('Given_DoanNoSession_Then_SigninNote', () => {
		// Arrange
		// Act
		const root = mountPage('doan');
		// Assert
		expect(notes(root)[0].textContent).toBe(SIGNIN);
		expect(hoisted.load).not.toHaveBeenCalled();
	});

	it('Given_DoanLedgerRejects_Then_SigninNote', async () => {
		// Arrange
		hoisted.load.mockRejectedValue(new Error('ledger down'));
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(notes(root)).toHaveLength(1);
		expect(notes(root)[0].textContent).toBe(SIGNIN);
	});

	it('Given_NoiSessionHsk1_Then_NoNoteOneRedHoldPrompt', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('noi');
		// Assert
		expect(notes(root)).toHaveLength(0);
		expect(root.querySelector('[data-part="prompt"] [lang="zh"]')?.textContent).toBe(
			'你家有几口人？'
		);
		expect(root.querySelectorAll('[data-rec]')).toHaveLength(1);
		expect(reds(root)).toHaveLength(1);
		expect(reds(root)[0].textContent?.trim()).toBe('Giữ để nói');
		const back = backLink(root);
		expect(back.classList.contains('bg-lantern-red')).toBe(false);
		expect(back.classList.contains('border-ruled-line')).toBe(true);
	});

	it('Given_NoiNoSession_Then_SigninNoFlow', () => {
		// Arrange
		// Act
		const root = mountPage('noi');
		// Assert
		expect(notes(root)[0].textContent).toBe(SIGNIN);
		expect(root.querySelectorAll('[data-part="prompt"], [data-rec]')).toHaveLength(0);
		expect(backLink(root).classList.contains('bg-lantern-red')).toBe(true);
	});

	it('Given_NoiSessionHsk3_When_LedgerPending_Then_NoPromptUntilLoaded', async () => {
		// Arrange
		current = hsk3();
		let loaded: (l: Ledger) => void = () => {};
		hoisted.load.mockReturnValue(new Promise<Ledger>((r) => (loaded = r)));
		const root = await mountWithSession('noi');
		expect(root.querySelectorAll('[data-part="prompt"], [data-rec]')).toHaveLength(0);
		// Act
		loaded(ledger);
		await settle();
		// Assert
		expect(root.querySelector('[data-part="prompt"] [lang="zh"]')?.textContent).toBe(
			'你有什么爱好？为什么喜欢？'
		);
	});

	it('Given_NoiSessionHsk3_Then_Hsk3Prompt', async () => {
		// Arrange
		current = hsk3();
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('noi');
		// Assert
		expect(notes(root)).toHaveLength(0);
		expect(root.querySelector('[data-part="prompt"] [lang="zh"]')?.textContent).toBe(
			'你有什么爱好？为什么喜欢？'
		);
	});

	it('Given_DoanSessionHsk3_Then_NoDemoNote', async () => {
		// Arrange
		current = hsk3();
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(notes(root)).toHaveLength(0);
		expect(reds(root)).toHaveLength(1);
	});

	it.each(SKILL_KEYS)('Given_AnyK_%s_Then_NoChuaCoTrongBanDemo', async (k) => {
		// Arrange
		current = hsk3();
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession(k);
		// Assert
		if (k !== 'thi') expect(root.textContent).not.toContain('Chưa có trong bản demo');
		expect(mountPage(k).textContent).not.toContain('Chưa có trong bản demo');
	});

	it('Given_DoanHsk1_Then_NoButtonNoInputOneNote', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(root.querySelectorAll('button, input, textarea')).toHaveLength(0);
		expect(notes(root)).toHaveLength(1);
		expect(backLink(root).classList.contains('bg-lantern-red')).toBe(true);
	});

	it('Given_DoanHsk2_Then_NoTextarea', async () => {
		// Arrange
		current = atLevel(2);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(root.querySelectorAll('button, input, textarea')).toHaveLength(0);
		expect(notes(root)[0].textContent).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 2.');
	});

	it.each([
		['NoAttempt', atLevel(3)],
		['OnlyWrong', answered(atLevel(3), 'c', false)]
	])('Given_DoanHsk3Unlocked%s_Then_NoButtonNoInputHsk2Note', async (_, state) => {
		// Arrange
		current = state;
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(root.querySelectorAll('button, input, textarea')).toHaveLength(0);
		expect(notes(root)[0].textContent).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 2.');
	});

	it('Given_DoanNoSession_Then_NoTextarea', () => {
		// Arrange
		// Act
		const root = mountPage('doan');
		// Assert
		expect(root.querySelectorAll('textarea')).toHaveLength(0);
	});

	it('Given_DoanLedgerRejects_Then_NoTextarea', async () => {
		// Arrange
		hoisted.load.mockRejectedValue(new Error('ledger down'));
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(root.querySelectorAll('textarea')).toHaveLength(0);
	});

	it('Given_DoanHsk3_Then_OneTextareaBackLinkOutline', async () => {
		// Arrange
		current = hsk3();
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountWithSession('doan');
		// Assert
		expect(root.querySelectorAll('textarea')).toHaveLength(1);
		const back = backLink(root);
		expect(back.classList.contains('bg-lantern-red')).toBe(false);
		expect(back.classList.contains('border-ruled-line')).toBe(true);
		expect(reds(root)).toHaveLength(1);
		expect(reds(root)[0].textContent?.trim()).toBe('Nộp bài');
	});

	it('Given_DoanHsk2_When_PublishHsk3_Then_TextareaAppears', async () => {
		// Arrange
		current = atLevel(2);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountWithSession('doan');
		expect(root.querySelectorAll('textarea')).toHaveLength(0);
		// Act
		publish(hsk3());
		await settle();
		// Assert
		expect(root.querySelectorAll('textarea')).toHaveLength(1);
	});

	it('Given_DoanHsk3_When_Submit_Then_InvokeGradeWithBody', async () => {
		// Arrange
		current = hsk3();
		hoisted.load.mockResolvedValue(ledger);
		hoisted.invoke.mockResolvedValue({
			data: {
				sentences: [{ text: '我周末去公园。', ok: true, feedback_vi: 'Câu đúng.' }],
				score: 72,
				label: 'điểm ước tính'
			},
			error: null
		});
		const root = await mountWithSession('doan');
		const area = root.querySelector('textarea')!;
		area.value = '我周末去公园。';
		area.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		// Act
		root.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
		await settle();
		await settle();
		// Assert
		expect(hoisted.invoke).toHaveBeenCalledTimes(1);
		expect(hoisted.invoke).toHaveBeenCalledWith('grade', {
			body: { kind: 'doan', level: 3, prompt: 'weekend', text: '我周末去公园。' }
		});
		expect(root.querySelector('[data-part="result"] h2')?.textContent).toBe('72/100');
	});

	it('Given_ThiHsk1Lv1_Then_OneDashedNoteAc4Lv1Literal', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountThi(1);
		// Assert
		const found = notes(root);
		expect(found).toHaveLength(1);
		expect(found[0].textContent).toBe('Mở khi bạn qua bài cuối của HSK 1.');
		expect(found[0].classList.contains('border-dashed')).toBe(true);
	});

	it('Given_ThiHsk1Lv2_Then_Ac4Lv2Literal', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountThi(2);
		// Assert
		expect(notes(root)[0].textContent).toBe('Mở khi bạn đỗ thi thử HSK 1.');
	});

	it('Given_Hsk2Unlocked_NoMockTaken_When_ThiLv2_Then_NoteAgreesWithChip', async () => {
		// Arrange: HSK 1 lessons passed, HSK 2 open, h1-mock-1 not passed
		current = answered(atLevel(2), 'a', true);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountThi(2);
		// Assert: the chip and the note both read the HSK 1 mock gate
		expect(notes(root)[0].textContent).toBe('Mở khi bạn đỗ thi thử HSK 1.');
	});

	it('Given_ThiHsk1Lv2_When_PublishHsk2_Then_NoteStaysOnHsk1Gate', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(2);
		expect(notes(root)[0].textContent).toBe('Mở khi bạn đỗ thi thử HSK 1.');
		// Act
		publish(atLevel(2));
		await settle();
		// Assert: HSK 1 mock is still not passed, so the note reads the same gate as the chip
		expect(notes(root)).toHaveLength(1);
		expect(notes(root)[0].textContent).toBe('Mở khi bạn đỗ thi thử HSK 1.');
	});

	it('Given_ThiNoSessionLv2_Then_S1ThiNote', async () => {
		// Arrange
		// Act
		const root = await mountThi(2, false);
		// Assert
		expect(notes(root)[0].textContent).toBe('Chưa có đề trong bản demo.');
		expect(hoisted.load).not.toHaveBeenCalled();
	});

	it('Given_ThiLedgerRejectsLv2_Then_S1ThiNote', async () => {
		// Arrange
		hoisted.load.mockRejectedValue(new Error('ledger down'));
		// Act
		const root = await mountThi(2);
		// Assert
		expect(notes(root)).toHaveLength(1);
		expect(notes(root)[0].textContent).toBe('Chưa có đề trong bản demo.');
	});

	it('Given_ThiHsk1Lv2_Then_NoButtonNoInputOneNote', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		// Act
		const root = await mountThi(2);
		// Assert
		expect(root.querySelectorAll('button, input')).toHaveLength(0);
		expect(notes(root)).toHaveLength(1);
	});

	it('Given_DoanHsk1Lv3_Then_Ac3Literal', async () => {
		// Arrange
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		target = document.createElement('div');
		document.body.append(target);
		app = mount(Page, {
			target,
			props: { data: { k: 'doan', lv: 3, session } } as never
		}) as Record<string, unknown>;
		// Act
		await settle();
		// Assert
		expect(notes(target)[0].textContent).toBe('Mở khi bạn tới HSK 3. Bạn đang ở HSK 1.');
	});

	it('Given_Hsk1Open_When_K2Thi_Then_TwoRowsOfficialDisabled', async () => {
		current = hsk1Open();
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		const rows = [
			...root.querySelectorAll(
				'[data-part=mock-list] > li > [data-part], [data-part=mock-list] > li[data-part]'
			)
		];
		expect(rows.map((r) => r.getAttribute('data-part'))).toEqual(['mock-row', 'mock-official']);
		expect(rows[0].getAttribute('data-id')).toBe('h1-mock-1');
		expect(text(rows[0])).toBe('Đề 1 40 câu · 32 phút');
		expect(text(rows[1])).toBe('Đề chính thức sắp có');
		expect(rows[1].getAttribute('aria-disabled')).toBe('true');
		expect(rows[1].querySelector('a, button')).toBeNull();
		expect(notes(root)).toHaveLength(0);
	});

	it('Given_Exam135_When_K2Thi_Then_Best135Of200', async () => {
		current = withExam(withExam(withExam(hsk1Open(), '135'), '110'), '190', 'practice');
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		expect(text(root.querySelector('[data-part=mock-row] [data-part=best]'))).toBe(
			'Điểm thi thật cao nhất: 135/200'
		);
		expect(root.querySelector('[data-part=mock-official] [data-part=best]')).toBeNull();
	});

	it('Given_NoExam_When_K2Thi_Then_NoBestLine', async () => {
		current = withExam(hsk1Open(), '190', 'practice');
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		expect(root.querySelector('[data-part=best]')).toBeNull();
		expect(root.textContent).not.toContain('Điểm thi thật');
	});

	it('Given_TapLuyen_When_K2Thi_Then_PressedMoves', async () => {
		current = hsk1Open();
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		const group = root.querySelector('[data-part=modes]')!;
		expect(group.getAttribute('role')).toBe('group');
		expect(group.getAttribute('aria-label')).toBe('Chế độ làm bài');
		const modes = () => [...group.querySelectorAll<HTMLButtonElement>('button.mode')];
		const pressed = () => modes().map((b) => [b.dataset.m, b.getAttribute('aria-pressed')]);
		expect(modes().map((b) => text(b))).toEqual([
			'Thi thật Có giờ, nghe 2 lần, xem đáp án cuối bài',
			'Luyện Không giờ, xem đáp án từng câu'
		]);
		expect(pressed()).toEqual([
			['exam', 'true'],
			['practice', 'false']
		]);
		modes()[1].click();
		flushSync();
		expect(pressed()).toEqual([
			['exam', 'false'],
			['practice', 'true']
		]);
		modes()[1].click();
		flushSync();
		expect(pressed()).toEqual([
			['exam', 'false'],
			['practice', 'true']
		]);
	});

	it('Given_Hsk1Locked_When_K2Thi_Then_NoteOnly', async () => {
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		expect(root.querySelector('[data-part=mock-list]')).toBeNull();
		expect(root.querySelector('[data-part=modes]')).toBeNull();
		expect(notes(root).map((n) => n.textContent)).toEqual(['Mở khi bạn qua bài cuối của HSK 1.']);
	});

	it('Given_Hsk1Open_Then_StartHrefModeExam', async () => {
		current = hsk1Open();
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		const start = root.querySelector('a[data-part=start]');
		expect(text(start)).toBe('Bắt đầu');
		expect(start?.getAttribute('href')).toBe('/practice/mock/1?mode=exam');
		expect([...root.querySelectorAll('a')].map(text)).not.toContain('Về Luyện tập');
	});

	it('Given_TapLuyen_Then_HrefModePractice', async () => {
		current = hsk1Open();
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		root.querySelector<HTMLButtonElement>('button.mode[data-m=practice]')!.click();
		flushSync();
		const href = () => root.querySelector('a[data-part=start]')?.getAttribute('href');
		expect(href()).toBe('/practice/mock/1?mode=practice');
		root.querySelector<HTMLButtonElement>('button.mode[data-m=exam]')!.click();
		flushSync();
		expect(href()).toBe('/practice/mock/1?mode=exam');
	});

	it('Given_Hsk1Locked_Then_VeLuyenTap', async () => {
		current = atLevel(1);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(1);
		expect(root.querySelector('a[data-part=start]')).toBeNull();
		const back = [...root.querySelectorAll('a')].find((a) => text(a) === 'Về Luyện tập');
		expect(back?.getAttribute('href')).toBe('/practice');
	});

	it('Given_Lv2_Then_VeLuyenTap', async () => {
		current = atLevel(2);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(2);
		expect(root.querySelector('a[data-part=start]')).toBeNull();
		expect([...root.querySelectorAll('a')].map(text)).toContain('Về Luyện tập');
	});

	it('Given_Lv2_When_K2Thi_Then_TodayNote', async () => {
		current = atLevel(2);
		hoisted.load.mockResolvedValue(ledger);
		const root = await mountThi(2);
		expect(root.querySelector('[data-part=mock-list]')).toBeNull();
		expect(notes(root).map((n) => n.textContent)).toEqual(['Mở khi bạn đỗ thi thử HSK 1.']);
	});
});
