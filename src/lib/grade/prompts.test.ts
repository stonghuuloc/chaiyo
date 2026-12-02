import { describe, expect, it } from 'vitest';
import { NOI_PROMPTS, noiPrompts } from './prompts';

describe('noiPrompts', () => {
	it('Given_EachLevel_Then_OneAnswerOneRetell', () => {
		for (const level of [1, 2, 3, 4, 5, 6]) {
			const kinds = noiPrompts(level).map((p) => p.kind);
			expect(kinds).toEqual(['answer', 'retell']);
			expect(noiPrompts(level).every((p) => p.level === level)).toBe(true);
		}
	});

	it('Given_Hsk1_Then_FamilyFirst', () => {
		expect(noiPrompts(1)[0]).toMatchObject({
			id: 'h1-family',
			zh: '你家有几口人？',
			vi: 'Nhà bạn có mấy người?',
			minChars: 8
		});
	});

	it('Given_Retell_Then_ThreePoints', () => {
		const retells = Object.values(NOI_PROMPTS).filter((p) => p.kind === 'retell');
		expect(retells).toHaveLength(6);
		for (const p of retells) expect(p.points).toHaveLength(3);
		expect(NOI_PROMPTS['h1-retell'].points).toEqual(['王丽', '是老师', '女儿五岁']);
	});

	it('Given_Answer_Then_NoPoints', () => {
		for (const p of Object.values(NOI_PROMPTS).filter((p) => p.kind === 'answer'))
			expect(p.points).toBeUndefined();
	});

	it('Given_Ids_Then_Unique', () => {
		const ids = Object.values(NOI_PROMPTS).map((p) => p.id);
		expect(new Set(ids).size).toBe(12);
		for (const [key, p] of Object.entries(NOI_PROMPTS)) expect(p.id).toBe(key);
	});

	it('Given_Level7_Then_Empty', () => {
		expect(noiPrompts(7)).toEqual([]);
	});
});
