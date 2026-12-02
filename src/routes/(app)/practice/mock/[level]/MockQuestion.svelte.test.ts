import { flushSync, mount, unmount } from 'svelte';
import type { Cta, Mode } from '#lib/lesson/types.js';
import type { LookupHit } from '#lib/catalog/index.js';
import { h1Mock } from '#lib/mock/fixtures/h1-mock.js';
import { createRun, picUrl, type RunItem } from '#lib/mock/run.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MockQuestion from './MockQuestion.svelte';
import WithLookup from '../../../../../test/WithLookup.svelte';

const hoisted = vi.hoisted(() => ({
	lookup: vi.fn(async (sentenceId: string, i: number) => ({
		hanzi: '我',
		pinyin: 'wǒ',
		hanviet: 'ngã',
		meaning: 'tôi',
		sentenceId,
		start: i
	}))
}));

vi.mock('#lib/catalog/app.js', () => ({ catalog: { lookup: hoisted.lookup } }));

const open = vi.fn();
const ctx = { open, hit: () => null as LookupHit | null };

const items = createRun(h1Mock(), 'exam').items;

let target: HTMLDivElement | undefined;
let app: ReturnType<typeof mount> | undefined;

const mountQuestion = (
	props: {
		entry?: RunItem;
		mode?: Mode;
		last?: boolean;
		playsLeft?: number | null;
		lookupCtx?: typeof ctx;
	} = {}
) => {
	const picks: string[] = [];
	const onplay = vi.fn();
	let cta: Cta | undefined;
	target = document.createElement('div');
	document.body.append(target);
	const questionProps = {
		entry: props.entry ?? items[0],
		mockId: 'h1-mock-1',
		ask: 'Nghe · phần 1 · câu 1/40',
		mode: props.mode ?? 'test',
		last: props.last ?? false,
		playsLeft: props.playsLeft === undefined ? 2 : props.playsLeft,
		onplay,
		cta: (c: Cta) => (cta = c),
		next: (p: string) => picks.push(p)
	};
	app = props.lookupCtx
		? mount(WithLookup, {
				target,
				props: { ctx: props.lookupCtx, view: MockQuestion, props: questionProps }
			})
		: mount(MockQuestion, { target, props: questionProps });
	flushSync();
	const root = target;
	const tap = (el: Element) =>
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
	const check = () => {
		cta?.onclick();
		flushSync();
	};
	return {
		root,
		options: () => [...root.querySelectorAll<HTMLButtonElement>('[data-part=opts] button')],
		cta: () => cta!,
		picks,
		onplay,
		tap,
		check
	};
};

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	target = undefined;
	app = undefined;
	hoisted.lookup.mockClear();
	open.mockClear();
});

describe('MockQuestion', () => {
	it('Given_Item_Then_AskAndPartTitle', () => {
		const { root } = mountQuestion();
		expect(text(root.querySelector('p[data-part=ask]'))).toBe('Nghe · phần 1 · câu 1/40');
		expect(text(root.querySelector('h2'))).toBe('Nghe rồi chọn tranh đúng');
	});

	it('Given_Exam_When_Pick_Then_NoMark_CtaCauTiep', () => {
		const { options, cta, picks, root } = mountQuestion();
		expect([cta().label, cta().disabled, cta().hint]).toEqual([
			'Câu tiếp',
			true,
			'Chọn một đáp án'
		]);
		options()[0].click();
		flushSync();
		expect(options()[0].getAttribute('aria-pressed')).toBe('true');
		expect([cta().label, cta().disabled, cta().hint]).toEqual(['Câu tiếp', false, '']);
		cta().onclick();
		flushSync();
		expect(picks).toEqual(['huoche']);
		expect(root.querySelector('[data-mark]')).toBeNull();
		expect(text(root.querySelector('[data-part=verdict]'))).toBe('');
	});

	it('Given_ExamLast_Then_NopBai', () => {
		const { cta } = mountQuestion({ entry: items[19], last: true });
		expect(cta().label).toBe('Nộp bài');
	});

	it('Given_Practice_When_WrongCheck_Then_TwoMarks_Explain_NoHint', () => {
		const { options, cta, picks, root } = mountQuestion({ entry: items[8], mode: 'feedback' });
		expect(cta().label).toBe('Kiểm tra');
		options()[1].click();
		flushSync();
		cta().onclick();
		flushSync();
		expect(options().map((b) => b.getAttribute('data-mark'))).toEqual(['right', 'wrong', null]);
		expect(text(root.querySelector('[data-part=verdict]'))).toBe(
			'Chưa đúng. Đáp án là A. 我在家。. 在哪儿 hỏi ở đâu, trả lời 我在…'
		);
		expect([cta().label, cta().hint]).toEqual(['Tiếp', '']);
		expect(picks).toEqual([]);
		cta().onclick();
		expect(picks).toEqual(['我很好。']);
	});

	it('Given_PracticePic_When_RightCheck_Then_ExplainTranhLetter', () => {
		const { options, cta, root } = mountQuestion({ mode: 'feedback' });
		options()[1].click();
		flushSync();
		cta().onclick();
		flushSync();
		expect(text(root.querySelector('[data-part=verdict]'))).toBe(
			'Đúng rồi. tranh B. 飞机 (phi cơ) là máy bay.'
		);
		options()[0].click();
		flushSync();
		expect(options()[0].getAttribute('aria-pressed')).toBe('false');
	});

	it('Given_Pic3_Then_3ImgAltTranhABC', () => {
		const { root } = mountQuestion();
		const opts = root.querySelector('[data-part=opts]')!;
		expect(opts.getAttribute('data-kind')).toBe('pic');
		const imgs = [...opts.querySelectorAll('img')];
		expect(imgs.map((i) => i.getAttribute('alt'))).toEqual(['Tranh A', 'Tranh B', 'Tranh C']);
		expect(imgs[1].getAttribute('src')).toBe(picUrl('h1-mock-1', 'feiji'));
		expect([...opts.querySelectorAll('[data-part=letter]')].map(text)).toEqual(['A', 'B', 'C']);
	});

	it('Given_Text_Then_LettersABC', () => {
		const { root } = mountQuestion({ entry: items[5] });
		const opts = root.querySelector('[data-part=opts]')!;
		expect(opts.getAttribute('data-kind')).toBe('text');
		expect(opts.querySelectorAll('img')).toHaveLength(0);
		expect([...opts.querySelectorAll('[data-part=letter]')].map(text)).toEqual(['A', 'B', 'C']);
		expect(text(opts.querySelector('button'))).toBe('A 我在家。');
	});

	it('Given_Listening_When_Tap_Then_OnPlay_Copy', () => {
		const { root, onplay } = mountQuestion({ playsLeft: 2 });
		const play = root.querySelector<HTMLButtonElement>('[data-part=listen] button')!;
		expect(play.disabled).toBe(false);
		expect(play.getAttribute('aria-label')).toBe('Nghe');
		expect(text(root.querySelector('[data-part=plays]'))).toBe('Còn 2 lượt nghe');
		play.click();
		expect(onplay).toHaveBeenCalledTimes(1);
		expect(root.querySelector('[data-part=prompt]')).toBeNull();
	});

	it('Given_PlaysLeft0_Then_PlayDisabled', () => {
		const { root } = mountQuestion({ playsLeft: 0 });
		expect(root.querySelector<HTMLButtonElement>('[data-part=listen] button')!.disabled).toBe(true);
		expect(text(root.querySelector('[data-part=plays]'))).toBe('Còn 0 lượt nghe');
	});

	it('Given_PlaysNull_Then_NgheLaiCopy', () => {
		const { root } = mountQuestion({ playsLeft: null, mode: 'feedback' });
		expect(text(root.querySelector('[data-part=plays]'))).toBe('Nghe lại bao nhiêu lần cũng được');
		expect(root.querySelector<HTMLButtonElement>('[data-part=listen] button')!.disabled).toBe(
			false
		);
	});

	it('Given_StarItem_Then_QLine', () => {
		const { root } = mountQuestion({ entry: items[35], playsLeft: null });
		expect(root.querySelector('[data-part=listen]')).toBeNull();
		expect(text(root.querySelector('[data-part=prompt]'))).toBe(items[35].item.text);
		const q = root.querySelector('[data-part=q]');
		expect(text(q)).toBe(items[35].item.q);
		expect(q?.querySelector('use')?.getAttribute('href')).toBe('#i-fill-star');
	});

	it('Given_ReadingNoQ_Then_NoQLine', () => {
		const { root } = mountQuestion({ entry: items[25], playsLeft: null });
		expect(text(root.querySelector('[data-part=prompt]'))).toBe('你好吗？');
		expect(root.querySelector('[data-part=q]')).toBeNull();
	});

	it('Given_NoContext_Then_NoDataI', () => {
		const { root } = mountQuestion({ entry: items[25], playsLeft: null });
		expect(root.querySelectorAll('[data-i]')).toHaveLength(0);
		expect(root.querySelector('[data-part=prompt]')!.textContent).toBe('你好吗？');
	});

	it('Given_PracticeUngraded_When_TapOptionHanzi_Then_Picked_NoOpen', () => {
		const { options, tap, root } = mountQuestion({
			entry: items[25],
			mode: 'feedback',
			playsLeft: null,
			lookupCtx: ctx
		});
		expect(root.querySelectorAll('[data-part=opts] [data-i]')).toHaveLength(0);
		tap(options()[0]);
		flushSync();
		expect(options()[0].getAttribute('aria-pressed')).toBe('true');
		expect(hoisted.lookup).not.toHaveBeenCalled();
		expect(open).not.toHaveBeenCalled();
	});

	it('Given_PracticeGraded_When_TapOptionHanzi_Then_Open_MarksSame', async () => {
		const { options, tap, check, root } = mountQuestion({
			entry: items[25],
			mode: 'feedback',
			playsLeft: null,
			lookupCtx: ctx
		});
		options()[0].click();
		check();
		const marks = options().map((b) => b.getAttribute('data-mark'));
		const pressed = options().map((b) => b.getAttribute('aria-pressed'));
		const hanzi = root.querySelector('[data-part=opts] [data-i]')!;
		tap(hanzi);
		await flush();
		expect(hoisted.lookup).toHaveBeenCalledWith('h1-mock-1:我很好，谢谢。', 0);
		expect(open).toHaveBeenCalledTimes(1);
		expect(options().map((b) => b.getAttribute('data-mark'))).toEqual(marks);
		expect(options().map((b) => b.getAttribute('aria-pressed'))).toEqual(pressed);
	});

	it('Given_PracticeGraded_When_TapOption_Then_PickSame', () => {
		const { options, tap, check } = mountQuestion({
			entry: items[25],
			mode: 'feedback',
			playsLeft: null,
			lookupCtx: ctx
		});
		options()[1].click();
		flushSync();
		check();
		const pressed = options().map((b) => b.getAttribute('aria-pressed'));
		tap(options()[2].querySelector('[data-part=letter]')!);
		flushSync();
		expect(options().map((b) => b.getAttribute('aria-pressed'))).toEqual(pressed);
		expect(open).not.toHaveBeenCalled();
	});

	it('Given_Prompt_Then_DataI_SentenceId_h1mock1', async () => {
		const { tap, root } = mountQuestion({
			entry: items[25],
			playsLeft: null,
			lookupCtx: ctx
		});
		const prompt = root.querySelector('[data-part=prompt]')!;
		expect(prompt.querySelectorAll('[data-i]').length).toBeGreaterThan(0);
		tap(prompt.querySelector('[data-i]')!);
		await flush();
		expect(hoisted.lookup).toHaveBeenCalledWith('h1-mock-1:你好吗？', 0);
		expect(open).toHaveBeenCalledTimes(1);
	});

	it('Given_Why_Then_DataI', () => {
		const { options, check, root } = mountQuestion({
			entry: items[8],
			mode: 'feedback',
			playsLeft: null,
			lookupCtx: ctx
		});
		options()[1].click();
		check();
		const why = items[8].item.why;
		const verdict = root.querySelector('[data-part=verdict]')!;
		expect(verdict.querySelectorAll('[data-i]').length).toBeGreaterThan(0);
		const span = [...verdict.querySelectorAll('[data-i]')].find((el) => el.textContent === why[0]);
		expect(span).toBeTruthy();
	});
});
