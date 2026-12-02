import { isHttpError } from '@sveltejs/kit';
import { CatalogError } from '#lib/catalog/index.js';
import { h1Mock } from '#lib/mock/fixtures/h1-mock.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ mock: vi.fn() }));
vi.mock('#lib/catalog/app.js', () => ({ catalog: { mock: hoisted.mock } }));

const { load } = await import('./+page');

const call = (level: string, query = '') =>
	load({
		params: { level },
		url: new URL(`http://x/practice/mock/${level}${query}`)
	} as never) as Promise<Record<string, unknown>>;

const rejection = async (p: Promise<unknown>) => {
	try {
		await p;
	} catch (e) {
		return e;
	}
	throw new Error('resolved');
};

beforeEach(() => {
	hoisted.mock.mockReset();
	hoisted.mock.mockResolvedValue({ contentSha: 'sha1', mock: h1Mock() });
});

describe('mock runner load', () => {
	it('Given_Lv1_Then_MockAndExam', async () => {
		const data = await call('1');
		expect(hoisted.mock).toHaveBeenCalledWith('h1-mock-1');
		expect(data).toMatchObject({
			shell: { template: 'focus' },
			level: 1,
			mode: 'exam',
			contentSha: 'sha1'
		});
		expect((data.mock as { id: string }).id).toBe('h1-mock-1');
	});

	it('Given_ModePractice_Then_Practice', async () => {
		expect((await call('1', '?mode=practice')).mode).toBe('practice');
	});

	it('Given_ModeX_Then_Exam', async () => {
		expect((await call('1', '?mode=x')).mode).toBe('exam');
	});

	it('Given_Lv2_Then_404', async () => {
		expect(isHttpError(await rejection(call('2')), 404)).toBe(true);
		expect(hoisted.mock).not.toHaveBeenCalled();
	});

	it('Given_Offline_Then_503', async () => {
		hoisted.mock.mockRejectedValue(new CatalogError('offline', 'h1-mock-1'));
		expect(isHttpError(await rejection(call('1')), 503)).toBe(true);
	});

	it('Given_NotFound_Then_404', async () => {
		hoisted.mock.mockRejectedValue(new CatalogError('not-found', 'h1-mock-1'));
		expect(isHttpError(await rejection(call('1')), 404)).toBe(true);
	});

	it('Given_OtherError_Then_Rethrown', async () => {
		const boom = new Error('boom');
		hoisted.mock.mockRejectedValue(boom);
		expect(await rejection(call('1'))).toBe(boom);
	});
});
