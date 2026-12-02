import { describe, expect, it } from 'vitest';
import { isSkipWaiting } from './update';

describe('isSkipWaiting', () => {
	it('Given_SkipWaitingMessage_When_Check_Then_True', () => {
		// Arrange
		const data = { type: 'skip-waiting' };

		// Act
		const value = isSkipWaiting(data);

		// Assert
		expect(value).toBe(true);
	});

	it('Given_AudioPrecacheOrNullOrBareString_When_Check_Then_False', () => {
		// Arrange
		const inputs: unknown[] = [{ type: 'audio-precache', urls: [] }, null, 'skip-waiting'];

		// Act
		const values = inputs.map(isSkipWaiting);

		// Assert
		expect(values).toEqual([false, false, false]);
	});
});
