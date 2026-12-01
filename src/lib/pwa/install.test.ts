import { describe, expect, it } from 'vitest';
import { DISMISS_KEY, markDismissed, readDismissed } from './install';

const fakeStorage = (seed?: string) => {
	const map = new Map<string, string>(seed === undefined ? [] : [[DISMISS_KEY, seed]]);
	return {
		map,
		getItem: (k: string) => map.get(k) ?? null,
		setItem: (k: string, v: string) => void map.set(k, v)
	};
};

const throwing = {
	getItem: (): string | null => {
		throw new Error('blocked');
	},
	setItem: (): void => {
		throw new Error('quota');
	}
};

describe('readDismissed', () => {
	it('Given_StoredEpoch_When_Read_Then_Number', () => {
		// Arrange
		const storage = fakeStorage('1796090410000');

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBe(1796090410000);
	});

	it('Given_Missing_When_Read_Then_Null', () => {
		// Arrange
		const storage = fakeStorage();

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});

	it('Given_Abc_When_Read_Then_Null', () => {
		// Arrange
		const storage = fakeStorage('abc');

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});

	it('Given_GetItemThrows_When_Read_Then_Null', () => {
		// Arrange
		const storage = throwing;

		// Act
		const value = readDismissed(storage);

		// Assert
		expect(value).toBeNull();
	});
});

describe('markDismissed', () => {
	it('Given_Now_When_Mark_Then_WritesDecimalString', () => {
		// Arrange
		const storage = fakeStorage();

		// Act
		markDismissed(storage, 1796090410000);

		// Assert
		expect(storage.map.get('chaiyo.install-dismissed')).toBe('1796090410000');
	});

	it('Given_SetItemThrows_When_Mark_Then_NoThrow', () => {
		// Arrange
		const storage = throwing;

		// Act
		const act = () => markDismissed(storage, 1796090410000);

		// Assert
		expect(act).not.toThrow();
	});
});
