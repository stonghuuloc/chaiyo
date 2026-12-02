import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { CAST } from '#lib/audio/cast.js';
import Page from './+page.svelte';

let target: HTMLDivElement | undefined;
let app: Record<string, unknown> | undefined;
const render = () => {
	target = document.createElement('div');
	document.body.append(target);
	app = mount(Page, { target }) as Record<string, unknown>;
	flushSync();
	const rows = () => [...target!.querySelectorAll('section li')];
	return {
		h1: () => target!.querySelector('h1')?.textContent?.trim(),
		h2s: () => [...target!.querySelectorAll('h2')].map((h) => h.textContent?.trim()),
		sections: () => [...target!.querySelectorAll('section')].map((s) => s.dataset.part),
		rows,
		row: (name: string) => rows().find((r) => r.querySelector('b')?.textContent?.trim() === name),
		back: () => target!.querySelector('header a')?.getAttribute('href'),
		icons: () =>
			[...target!.querySelectorAll('section')].map((s) => [
				...new Set([...s.querySelectorAll('li use')].map((u) => u.getAttribute('href')))
			])
	};
};

afterEach(() => {
	if (app) unmount(app);
	target?.remove();
	app = target = undefined;
});

describe('credits page', () => {
	it('Given_Page_Then_H1AndFourSectionsInOrder', () => {
		const v = render();
		expect(v.h1()).toBe('Nguồn & giấy phép');
		expect(v.h2s()).toEqual(['Biểu tượng', 'Dữ liệu', 'Âm thanh', 'Phông chữ']);
		expect(v.sections()).toEqual([
			'credits-icons',
			'credits-data',
			'credits-audio',
			'credits-fonts'
		]);
	});

	it('Given_Page_Then_FourteenRows', () => {
		const v = render();
		expect(v.rows()).toHaveLength(14);
		expect(v.rows().every((r) => !r.querySelector('a'))).toBe(true);
	});

	it.each([
		['Solar icons (480 Design)', 'CC BY 4.0'],
		['Tatoeba', 'CC BY 2.0 FR'],
		['CC-CEDICT', 'CC BY-SA'],
		['CVDICT', 'CC BY-SA'],
		['Hanzi Writer data', 'Arphic Public License'],
		['AR PL UKai', 'Arphic Public License'],
		['Giọng đọc TTS (Azure)', 'Microsoft Azure Speech, Product Terms']
	])('Given_Page_Then_EachAC2NameShowsItsLicence %s', (name, licence) => {
		const row = render().row(name);
		expect(row?.querySelector('small')?.textContent).toContain(licence);
	});

	it('Given_Page_Then_TtsRowShowsVoices', () => {
		const text = render().row('Giọng đọc TTS (Azure)')?.textContent ?? '';
		for (const v of Object.values(CAST.voices)) expect(text).toContain(v);
	});

	it('Given_Page_Then_BackLinksToMe', () => {
		expect(render().back()).toMatch(/\/me$/);
	});

	it('Given_Page_Then_EachRowHasItsGroupIcon', () => {
		expect(render().icons()).toEqual([
			['#i-fill-cards'],
			['#i-fill-book-open-text'],
			['#i-fill-headphones'],
			['#i-fill-pen']
		]);
	});
});
