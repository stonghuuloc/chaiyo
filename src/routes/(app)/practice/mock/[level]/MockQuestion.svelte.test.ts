import { flushSync, mount, unmount } from 'svelte';
import type { Cta, Mode } from '#lib/lesson/types.js';
import { h1Mock } from '#lib/mock/fixtures/h1-mock.js';
import { createRun, picUrl, type RunItem } from '#lib/mock/run.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MockQuestion from './MockQuestion.svelte';

const items = createRun(h1Mock(), 'exam').items;

let target: HTMLDivElement | undefined;
let app: ReturnType<typeof mount> | undefined;

const mountQuestion = (
	props: {
		entry?: RunItem;
		mode?: Mode;
		last?: boolean;
		playsLeft?: number | null;
	} = {}
) => {
	const picks: string[] = [];
	const onplay = vi.fn();
	let cta: Cta | undefined;
	target = document.createElement('div');
	document.body.append(target);
	app = mount(MockQuestion, {
		target,
		props: {
			entry: props.entry ?? items[0],
			ask: 'Nghe · phần 1 · câu 1/40',
			mode: props.mode ?? 'test',
			last: props.last ?? false,
			playsLeft: props.playsLeft === undefined ? 2 : props.playsLeft,
			onplay,
			cta: (c: Cta) => (cta = c),
			next: (p: string) => picks.push(p)
		}
	});
	flushSync();
	const root = target;
	return {
		root,
		options: () => [...root.querySelectorAll<HTMLButtonElement>('[data-part=opts] button')],
		cta: () => cta!,
		picks,
		onplay
	};
};

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	target = undefined;
	app = undefined;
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
});
