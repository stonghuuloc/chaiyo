import { IDBFactory } from 'fake-indexeddb';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CURRICULUM } from '#lib/curriculum/index.js';
import { memoryStore, openLedger, type Ledger } from '#lib/ledger/index.js';
import { initialState } from '#lib/study/index.js';
import MockLookupProbe from '../../test/MockLookupProbe.svelte';

const hoisted = vi.hoisted(() => ({
	lookup: vi.fn(async (sentenceId: string, i: number) => ({
		hanzi: '你',
		pinyin: 'nǐ',
		hanviet: 'nhĩ',
		meaning: 'bạn',
		sentenceId,
		start: i
	}))
}));

vi.mock('#lib/catalog/app.js', () => ({
	catalog: {
		lookup: hoisted.lookup,
		thin: async () => null,
		find: async () => ({ word: null, char: null })
	}
}));

const settle = async () => {
	for (let i = 0; i < 5; i++) {
		await new Promise((r) => setTimeout(r, 0));
		await tick();
	}
	flushSync();
};

const ledgerFor = () =>
	openLedger({
		initial: initialState({ curriculum: CURRICULUM, tz: 'Asia/Ho_Chi_Minh' }),
		store: memoryStore(),
		db: `mock-lookup-${Math.random()}`,
		idb: new IDBFactory()
	});

const render = async (enabled: boolean, ledger: Ledger | null) => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(MockLookupProbe, { target, props: { enabled, ledger } });
	await settle();
};

const spans = () => [...document.body.querySelectorAll<HTMLElement>('[data-i]')];
const dialog = () => document.querySelector('[role="dialog"]');
const tap = (el: Element) =>
	el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));

let app: ReturnType<typeof mount> | undefined;
let target: HTMLElement | undefined;

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	app = undefined;
	target = undefined;
	hoisted.lookup.mockClear();
});

describe('MockLookup', () => {
	it('Given_Enabled_Then_DataISpans', async () => {
		// Arrange / Act
		await render(true, await ledgerFor());
		// Assert
		expect(spans().map((s) => s.textContent)).toEqual(['你', '好']);
	});

	it('Given_Disabled_Then_NoDataI', async () => {
		// Arrange / Act
		await render(false, await ledgerFor());
		// Assert
		expect(spans()).toHaveLength(0);
		expect(document.body.textContent?.trim()).toBe('你好');
	});

	it('Given_EnabledLedger_When_Tap_Then_Dialog_LookupHanzi', async () => {
		// Arrange
		await render(true, await ledgerFor());
		// Act
		tap(spans()[0]);
		await settle();
		// Assert
		expect(hoisted.lookup).toHaveBeenCalledWith('m-test:你好', 0);
		expect(dialog()).not.toBeNull();
		expect(document.querySelector('[data-part="lookup-hanzi"]')?.textContent).toBe('你');
		expect(document.querySelector('[data-part="lookup-pinyin"]')?.textContent).toBe('nǐ');
	});

	it('Given_LedgerNull_When_Tap_Then_NoDialog', async () => {
		// Arrange
		await render(true, null);
		// Act
		tap(spans()[0]);
		await settle();
		// Assert
		expect(dialog()).toBeNull();
	});

	it('Given_Open_When_Escape_Then_Closed', async () => {
		// Arrange
		await render(true, await ledgerFor());
		tap(spans()[0]);
		await settle();
		expect(dialog()).not.toBeNull();
		// Act
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		await settle();
		// Assert
		expect(dialog()).toBeNull();
	});
});
