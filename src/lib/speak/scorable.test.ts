import { describe, expect, it } from 'vitest';
import { scorable } from './scorable';

describe('scorable', () => {
	it('Given_BuKeqi_When_Scorable_Then_True', () => {
		expect(scorable('不客气。', 'bú kèqi')).toBe(true);
	});

	it('Given_NiJiaoShenmeMingzi_When_Scorable_Then_True', () => {
		expect(scorable('你叫什么名字？', 'nǐ jiào shénme míngzi?')).toBe(true);
	});

	it('Given_Duibuqi_When_Scorable_Then_True', () => {
		expect(scorable('对不起！', 'duìbuqǐ')).toBe(true);
	});

	it('Given_Erhua_When_Scorable_Then_True', () => {
		expect(scorable('一点儿', 'yìdiǎnr')).toBe(true);
	});

	it('Given_MisalignedPinyin_When_Scorable_Then_False', () => {
		expect(scorable('你好', 'nǐ')).toBe(false);
	});

	it('Given_NoHanzi_When_Scorable_Then_False', () => {
		expect(scorable('？', 'a')).toBe(false);
	});
});
