import { describe, expect, it } from 'vitest';
import { CAST } from '#lib/audio/cast.js';
import { CREDITS, stale, uncredited } from './credits.js';

describe('uncredited', () => {
	it('Given_KeyNoCreditCovers_When_Uncredited_Then_NamesIt', () => {
		expect(uncredited(['a', 'new-set'], [{ covers: ['a'] }])).toEqual(['new-set']);
	});

	it('Given_AllCovered_When_Uncredited_Then_Empty', () => {
		expect(uncredited(['b', 'a'], [{ covers: ['a'] }, { covers: ['b'] }])).toEqual([]);
	});

	it('Given_DuplicateKeys_Then_ReportedOnce', () => {
		expect(uncredited(['z', 'x', 'z', 'x'], [{ covers: [] }])).toEqual(['x', 'z']);
	});
});

describe('stale', () => {
	it('Given_CoverNotInKeys_When_Stale_Then_NamesIt', () => {
		expect(stale(['a'], [{ covers: ['gone', 'a'] }, { covers: ['old'] }])).toEqual(['gone', 'old']);
	});
});

describe('CREDITS', () => {
	it.each([
		['Solar icons (480 Design)', 'CC BY 4.0'],
		['Tatoeba', 'CC BY 2.0 FR'],
		['CC-CEDICT', 'CC BY-SA'],
		['CVDICT', 'CC BY-SA'],
		['Hanzi Writer data', 'Arphic Public License'],
		['AR PL UKai', 'Arphic Public License']
	])('Given_Credits_Then_AC2PairsPresent %s', (name, licence) => {
		expect(CREDITS.find((c) => c.name === name)?.licence).toContain(licence);
	});

	it('Given_Credits_Then_AC2PairsPresent voices', () => {
		const tts = CREDITS.find((c) => c.id === 'azure-tts');
		for (const v of Object.values(CAST.voices)) expect(tts?.source).toContain(v);
		expect(tts?.covers).toEqual(Object.values(CAST.voices));
	});

	it('Given_Credits_Then_FourteenInGroupOrder', () => {
		expect(CREDITS).toHaveLength(14);
		expect([...new Set(CREDITS.map((c) => c.group))]).toEqual(['icons', 'data', 'audio', 'fonts']);
	});
});
