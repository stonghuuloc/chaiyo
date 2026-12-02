import { flushSync, mount, tick, unmount } from 'svelte';
import type { GradeOutcome } from '#lib/grade/client.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DoanFlow from './DoanFlow.svelte';

const AC4_TEXT = '我周末去公园。我们吃了很多饭。';
const RESULT: GradeOutcome = {
	ok: true,
	result: {
		sentences: [
			{ text: '我周末去公园。', ok: true, feedback_vi: 'Câu đúng ngữ pháp.' },
			{ text: '我们吃了很多饭。', ok: false, feedback_vi: 'Thiếu bổ ngữ.' }
		],
		score: 72,
		label: 'điểm ước tính'
	}
};

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
});

const settle = async () => {
	flushSync();
	await tick();
	await Promise.resolve();
	await Promise.resolve();
	flushSync();
};

const render = (grade: (input: unknown) => Promise<GradeOutcome> = vi.fn()) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(DoanFlow, { target, props: { level: 3, grade } }) as Record<string, unknown>;
	flushSync();
	return target;
};

const textarea = (root: HTMLElement) => root.querySelector('textarea')!;
const submit = (root: HTMLElement) =>
	root.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const type = (root: HTMLElement, value: string) => {
	textarea(root).value = value;
	textarea(root).dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};
const send = async (root: HTMLElement) => {
	submit(root).click();
	await settle();
};

describe('DoanFlow', () => {
	it('Given_Hsk3_Then_PromptTextareaCounterSubmit', () => {
		// Arrange
		// Act
		const root = render();
		// Assert
		const prompt = root.querySelector('[data-part="prompt"]')!;
		expect(prompt.textContent).toContain('Đề bài');
		expect(prompt.querySelector('[lang="zh"]')?.textContent).toBe('介绍一下你的周末。');
		expect(prompt.textContent).toContain('Giới thiệu cuối tuần của bạn.');
		const area = textarea(root);
		expect(area.getAttribute('lang')).toBe('zh');
		expect(area.getAttribute('maxlength')).toBe('400');
		expect(area.getAttribute('aria-label')).toBe('Bài viết của bạn');
		expect(root.querySelector('[data-part="count"]')?.textContent).toBe('0 chữ');
		expect(submit(root).textContent?.trim()).toBe('Nộp bài');
		expect(submit(root).className).toContain('bg-lantern-red');
	});

	it('Given_EmptyOrSpaces_Then_SubmitDisabled', () => {
		// Arrange
		const root = render();
		expect(submit(root).disabled).toBe(true);
		// Act
		type(root, '   \n ');
		// Assert
		expect(submit(root).disabled).toBe(true);
		type(root, '我');
		expect(submit(root).disabled).toBe(false);
	});

	it('Given_Typed_Then_CounterCountsChars', () => {
		// Arrange
		const root = render();
		// Act
		type(root, `  ${AC4_TEXT} `);
		// Assert
		expect(root.querySelector('[data-part="count"]')?.textContent).toBe('15 chữ');
	});

	it('Given_Submit_Then_GradeCalledOnceWithLevelPromptText', async () => {
		// Arrange
		const grade = vi.fn(async () => RESULT);
		const root = render(grade);
		type(root, AC4_TEXT);
		// Act
		await send(root);
		// Assert
		expect(grade).toHaveBeenCalledTimes(1);
		expect(grade).toHaveBeenCalledWith({
			kind: 'doan',
			level: 3,
			prompt: 'weekend',
			text: AC4_TEXT
		});
	});

	it('Given_Pending_Then_SendingLabelDisabled', async () => {
		// Arrange
		const grade = vi.fn(() => new Promise<GradeOutcome>(() => {}));
		const root = render(grade);
		type(root, AC4_TEXT);
		// Act
		await send(root);
		// Assert
		expect(submit(root).textContent?.trim()).toBe('Đang chấm…');
		expect(submit(root).disabled).toBe(true);
		submit(root).click();
		await settle();
		expect(grade).toHaveBeenCalledTimes(1);
	});

	it('Given_Result_Then_Score72LabelTwoRowsSecondNotOk', async () => {
		// Arrange
		const root = render(async () => RESULT);
		type(root, AC4_TEXT);
		// Act
		await send(root);
		// Assert
		const result = root.querySelector('[data-part="result"]')!;
		expect(result.querySelector('h2')?.textContent).toBe('72/100');
		expect(result.querySelector('[data-part="label"]')?.textContent).toBe('điểm ước tính');
		const rows = [...result.querySelectorAll<HTMLElement>('[data-part="sentence"]')];
		expect(rows.map((r) => r.dataset.ok)).toEqual(['true', 'false']);
		expect(rows[0].querySelector('[lang="zh"]')?.textContent).toBe('我周末去公园。');
		expect(rows[0].textContent).toContain('Câu đúng');
		expect(rows[0].textContent).toContain('Câu đúng ngữ pháp.');
		const wrong = rows[1].querySelector('[lang="zh"]')!;
		expect(wrong.textContent).toBe('我们吃了很多饭。');
		expect(wrong.className).toContain('decoration-wavy');
		expect(wrong.className).toContain('decoration-lantern-red');
		expect(rows[0].querySelector('[lang="zh"]')!.className).not.toContain('decoration-wavy');
		expect(rows[1].textContent).toContain('Cần sửa');
		expect(rows[1].textContent).toContain('Thiếu bổ ngữ.');
		expect(root.querySelector('textarea')).toBeNull();
	});

	it('Given_Result_When_Retry_Then_TextareaKeepsText', async () => {
		// Arrange
		const root = render(async () => RESULT);
		type(root, AC4_TEXT);
		await send(root);
		const retry = [...root.querySelectorAll('button')].find(
			(b) => b.textContent?.trim() === 'Sửa và nộp lại'
		)!;
		// Act
		retry.click();
		flushSync();
		// Assert
		expect(root.querySelector('[data-part="result"]')).toBeNull();
		expect(textarea(root).value).toBe(AC4_TEXT);
		expect(submit(root).textContent?.trim()).toBe('Nộp bài');
	});

	it.each([
		['limit', 'Hôm nay bạn đã chấm đủ 50 bài. Mai chấm tiếp nhé.'],
		['failed', 'Chưa chấm được. Thử lại sau ít phút.']
	] as const)('Given_%s_Then_CopyTextKept', async (reason, copy) => {
		// Arrange
		const root = render(async () => ({ ok: false, reason }));
		type(root, AC4_TEXT);
		// Act
		await send(root);
		// Assert
		const error = root.querySelector('[data-part="error"]')!;
		expect(error.getAttribute('role')).toBe('alert');
		expect(error.textContent?.trim()).toBe(copy);
		expect(textarea(root).value).toBe(AC4_TEXT);
		expect(submit(root).disabled).toBe(false);
	});
});
