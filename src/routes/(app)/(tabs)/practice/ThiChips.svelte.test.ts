import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { LESSONS } from '#lib/curriculum/index.js';
import { initialState, type State } from '#lib/study/index.js';
import ThiChips from './ThiChips.svelte';
import { thiChips } from './thi';

const lastWritten = Math.max(...LESSONS.filter((l) => l.level === 1).map((l) => l.n));
const curriculum = {
	lessons: ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({
		id,
		level: i + 1,
		sections: [],
		words: []
	}))
};
const build = (unlockedTo: number, passed: string[] = []): State => {
	const state = initialState({ curriculum });
	for (const l of curriculum.lessons) {
		state.lessons[l.id].unlocked = l.level <= unlockedTo;
		state.lessons[l.id].passed = passed.includes(l.id);
	}
	state.placed = unlockedTo - 1;
	return state;
};

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;
const render = (state: State | ReturnType<typeof thiChips>) => {
	target = document.createElement('div');
	document.body.append(target);
	const view = 'chips' in state ? state : thiChips(state);
	app = mount(ThiChips, { target, props: { view } }) as Record<string, unknown>;
	flushSync();
	return {
		heading: () => target!.querySelector('h2')?.textContent,
		chips: () => [...target!.querySelectorAll<HTMLButtonElement>('[data-part=thi-chip]')],
		locks: () => target!.querySelectorAll('[data-part=thi-lock]').length,
		row: () => target!.querySelector<HTMLAnchorElement>('[data-part=thi-row]')!,
		rowIcon: () =>
			target!
				.querySelector('[data-part=thi-row] [data-part=thi-row-icon] use')
				?.getAttribute('href'),
		tap: (level: number) => {
			target!
				.querySelector<HTMLButtonElement>(`[data-part=thi-chip][data-level="${level}"]`)!
				.click();
			flushSync();
		}
	};
};

afterEach(() => {
	if (app) unmount(app as never);
	target?.remove();
	target = app = undefined;
});

describe('ThiChips', () => {
	it('Given_Level1_When_Mount_Then_HeadingSixChipsFiveLocksHsk1Selected', () => {
		// Arrange
		// Act
		const view = render(build(1));
		// Assert
		expect(view.heading()).toBe('Thi thử');
		expect(view.chips().map((c) => c.textContent?.trim())).toEqual([
			'HSK 1',
			'HSK 2',
			'HSK 3',
			'HSK 4',
			'HSK 5',
			'HSK 6'
		]);
		expect(view.locks()).toBe(5);
		expect(view.chips().map((c) => c.getAttribute('aria-selected'))).toEqual([
			'true',
			'false',
			'false',
			'false',
			'false',
			'false'
		]);
	});

	it('Given_Level1_When_Mount_Then_RowQuaBaiLastLessonHrefLv1', () => {
		// Arrange
		// Act
		const view = render(build(1));
		// Assert
		expect(view.row().textContent).toContain('Thi thử HSK 1');
		expect(view.row().textContent).toContain(`Qua Bài ${lastWritten} để mở thi thử HSK 1`);
		expect(view.row().getAttribute('href')).toMatch(/\?k=thi&lv=1$/);
	});

	it('Given_Level1_When_TapHsk2_Then_SelectedAndMoKhiDoThiThuHsk1HrefLv2', () => {
		// Arrange
		const view = render(build(1));
		// Act
		view.tap(2);
		// Assert
		expect(view.chips()[1].getAttribute('aria-selected')).toBe('true');
		expect(view.chips()[0].getAttribute('aria-selected')).toBe('false');
		expect(view.row().textContent).toContain('mở khi đỗ thi thử HSK 1');
		expect(view.row().getAttribute('href')).toMatch(/&lv=2$/);
	});

	it('Given_Level3_When_TapHsk1_Then_DaDo', () => {
		// Arrange
		const view = render(build(3));
		// Act
		view.tap(1);
		// Assert
		expect(view.row().textContent).toContain('đã đỗ · làm lại bất cứ lúc nào');
	});

	it('Given_Level5AllPassed_When_Mount_Then_DaMo', () => {
		// Arrange
		// Act
		const view = render(build(5, ['e']));
		// Assert
		expect(view.row().textContent).toContain('đã mở · vào làm bài');
	});

	it('Given_Next_When_Mount_Then_QuaBai40Copy_AndLock', () => {
		const after = [2, 3, 4, 5, 6].map((level) => ({ level, lock: true, line: 'after' as const }));
		const view = render({
			chips: [{ level: 1, lock: false, line: 'next', lesson: 40 }, ...after],
			selected: 1
		});
		expect(view.row().textContent).toContain('Qua Bài 40 để mở thi thử HSK 1');
		expect(view.rowIcon()).toBe('#i-fill-lock-simple');
	});

	it('Given_Ready_When_Mount_Then_Caret', () => {
		const view = render(build(5, ['e']));
		expect(view.rowIcon()).toBe('#i-regular-caret-right');
	});

	it('Given_Hsk2_When_Mount_Then_MoKhiDoHsk1', () => {
		const view = render(build(1, ['a']));
		view.tap(2);
		expect(view.row().textContent).toContain('mở khi đỗ thi thử HSK 1');
		expect(view.rowIcon()).toBe('#i-fill-lock-simple');
	});
});
