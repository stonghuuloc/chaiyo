import { describe, expect, it, vi } from 'vitest';
import { DAYS_KEY, readDays, saveDays } from './usage-view';

const store = (v: string | null) => ({
	getItem: vi.fn(() => v),
	setItem: vi.fn(),
	removeItem: vi.fn()
});

const broken = () => ({
	getItem: vi.fn(() => {
		throw new Error('denied');
	}),
	setItem: vi.fn(() => {
		throw new Error('denied');
	}),
	removeItem: vi.fn()
});

describe('usage range storage', () => {
	it('Given_Stored30_Then_30', () => {
		const s = store('30');
		expect(readDays(s)).toBe(30);
		expect(s.getItem).toHaveBeenCalledWith('chaiyo:usage-days');
	});

	it('Given_Stored7_Then_7', () => expect(readDays(store('7'))).toBe(7));

	it('Given_Missing_Then_7', () => expect(readDays(store(null))).toBe(7));

	it('Given_Junk_Then_7', () => expect(readDays(store('x'))).toBe(7));

	it('Given_GetItemThrows_Then_7', () => expect(readDays(broken())).toBe(7));

	it('Given_Save30_Then_KeyIs30', () => {
		const s = store(null);
		saveDays(s, 30);
		expect(DAYS_KEY).toBe('chaiyo:usage-days');
		expect(s.setItem).toHaveBeenCalledWith('chaiyo:usage-days', '30');
	});

	it('Given_SetItemThrows_Then_NoThrow', () => {
		const s = broken();
		expect(() => saveDays(s, 7)).not.toThrow();
		expect(s.setItem).toHaveBeenCalledWith('chaiyo:usage-days', '7');
	});
});
