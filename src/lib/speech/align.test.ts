import { describe, expect, it } from 'vitest';
import { alignScore, type Azure } from './align';
import meiguanxi from './fixtures/azure-meiguanxi.json';
import meiguanxin from './fixtures/azure-meiguanxin-wrong.json';

const word = (
	Word: string,
	ErrorType: string,
	AccuracyScore: number,
	graphemes?: [string, number][]
) => ({
	Word,
	ErrorType,
	AccuracyScore,
	Syllables: graphemes?.map(([Grapheme, s]) => ({ Grapheme, AccuracyScore: s }))
});
const azure = (words: ReturnType<typeof word>[], PronScore = 80): Azure => ({
	RecognitionStatus: 'Success',
	NBest: [{ PronScore, Words: words }]
});

describe('alignScore', () => {
	it('Given_MeiGuanxiFixture_When_Align_Then_ThreeOkScore100', () => {
		expect(alignScore(meiguanxi, '没关系。', 'méi guānxi')).toEqual({
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true },
				{ hanzi: '关', syl: 'guān', ok: true },
				{ hanzi: '系', syl: 'xi', ok: true }
			],
			score: 100
		});
	});

	it('Given_MeiGuanxinFixture_When_Align_Then_XinWrongScore65', () => {
		expect(alignScore(meiguanxin, '没关心', 'méi guānxīn')).toEqual({
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true },
				{ hanzi: '关', syl: 'guān', ok: true },
				{ hanzi: '心', syl: 'xīn', ok: false }
			],
			score: 65
		});
	});

	it('Given_ErhuaEr40_When_Align_Then_DianrWrong', () => {
		const az = azure([
			word('一点儿', 'Mispronunciation', 70, [
				['一', 90],
				['点', 85],
				['儿', 40]
			])
		]);
		expect(alignScore(az, '一点儿', 'yìdiǎnr')?.syllables).toEqual([
			{ hanzi: '一', syl: 'yì', ok: true },
			{ hanzi: '点儿', syl: 'diǎnr', ok: false }
		]);
	});

	it('Given_OmissionWord_When_Align_Then_ItsHanziWrong', () => {
		const az = azure([
			word('没', 'None', 100, [['没', 100]]),
			word('关系', 'Omission', 0, [
				['关', 90],
				['系', 90]
			])
		]);
		expect(alignScore(az, '没关系', 'méi guānxi')?.syllables.map((s) => s.ok)).toEqual([
			true,
			false,
			false
		]);
	});

	it('Given_InsertionWord_When_Align_Then_Skipped', () => {
		const az = azure([
			word('没', 'None', 100, [['没', 100]]),
			word('关', 'Insertion', 10, [['关', 10]]),
			word('关系', 'None', 95, [
				['关', 95],
				['系', 95]
			])
		]);
		expect(alignScore(az, '没关系', 'méi guānxi')?.syllables.map((s) => s.ok)).toEqual([
			true,
			true,
			true
		]);
	});

	it('Given_WordWithoutSyllables_When_Align_Then_WordScoreSpread', () => {
		const az = azure([word('没', 'None', 100), word('关系', 'Mispronunciation', 50)]);
		expect(alignScore(az, '没关系', 'méi guānxi')?.syllables.map((s) => s.ok)).toEqual([
			true,
			false,
			false
		]);
	});

	it('Given_MissingGrapheme_When_Align_Then_HanziWrong', () => {
		const az = azure([
			word('没关', 'None', 100, [
				['没', 100],
				['关', 100]
			])
		]);
		expect(alignScore(az, '没关系', 'méi guānxi')?.syllables.map((s) => s.ok)).toEqual([
			true,
			true,
			false
		]);
	});

	it('Given_UnalignedPinyin_When_Align_Then_Null', () => {
		expect(alignScore(meiguanxi, '没关系', 'méi guān')).toBeNull();
	});

	it('Given_NoNBest_When_Align_Then_Null', () => {
		expect(alignScore({ RecognitionStatus: 'Success' }, '没关系', 'méi guānxi')).toBeNull();
	});
});
