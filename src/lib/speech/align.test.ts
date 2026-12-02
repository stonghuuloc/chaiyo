import { describe, expect, it, vi } from 'vitest';
import { alignScore, type Azure } from './align';
import meiguanxi from './fixtures/azure-meiguanxi.json';
import meiguanxin from './fixtures/azure-meiguanxin-wrong.json';
import { concatAt, dip, flat, glide, RATE, tone } from './fixtures/synth';
import * as pitch from './pitch';

const word = (
	Word: string,
	ErrorType: string,
	AccuracyScore: number,
	graphemes?: [string, number, number?, number?][]
) => ({
	Word,
	ErrorType,
	AccuracyScore,
	Syllables: graphemes?.map(([Grapheme, s, Offset, Duration]) => ({
		Grapheme,
		AccuracyScore: s,
		Offset,
		Duration
	}))
});
const azure = (words: ReturnType<typeof word>[], PronScore = 80): Azure => ({
	RecognitionStatus: 'Success',
	NBest: [{ PronScore, Words: words }]
});

describe('alignScore', () => {
	it('Given_MeiGuanxiFixture_When_Align_Then_ThreeOkScore100', () => {
		expect(alignScore(meiguanxi, '没关系。', 'méi guānxi')).toEqual({
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true, tone: { expected: 2, heard: null, match: null } },
				{ hanzi: '关', syl: 'guān', ok: true, tone: { expected: 1, heard: null, match: null } },
				{ hanzi: '系', syl: 'xi', ok: true, tone: { expected: 5, heard: null, match: null } }
			],
			score: 100
		});
	});

	it('Given_MeiGuanxinFixture_When_Align_Then_XinWrongScore65', () => {
		expect(alignScore(meiguanxin, '没关心', 'méi guānxīn')).toEqual({
			syllables: [
				{ hanzi: '没', syl: 'méi', ok: true, tone: { expected: 2, heard: null, match: null } },
				{ hanzi: '关', syl: 'guān', ok: true, tone: { expected: 1, heard: null, match: null } },
				{ hanzi: '心', syl: 'xīn', ok: false, tone: { expected: 1, heard: null, match: null } }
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
			{ hanzi: '一', syl: 'yì', ok: true, tone: { expected: 4, heard: null, match: null } },
			{ hanzi: '点儿', syl: 'diǎnr', ok: false, tone: { expected: 3, heard: null, match: null } }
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

const ticks = (t: number) => Math.round(t * RATE);
const meiGuanxiWav = (xi: Float32Array) =>
	concatAt(
		[
			{ at: ticks(0.05), samples: tone(glide(180, 260), 0.31) },
			{ at: ticks(0.37), samples: tone(flat(220), 0.27) },
			{ at: ticks(0.65), samples: xi }
		],
		ticks(1.2)
	);
const pcm = (samples: Float32Array) => ({ samples, rate: RATE });
const tones = (az: Azure, hanzi: string, pinyin: string, samples: Float32Array) =>
	alignScore(az, hanzi, pinyin, pcm(samples))?.syllables.map((s) => s.tone);

describe('alignScore tone', () => {
	it('Given_MeiGuanxiWrongXi_When_Align_Then_XiExpected5Heard4MatchFalse', () => {
		const out = alignScore(
			meiguanxi,
			'没关系。',
			'méi guānxi',
			pcm(meiGuanxiWav(tone(glide(260, 160), 0.4)))
		);
		expect(out?.syllables).toEqual([
			{ hanzi: '没', syl: 'méi', ok: true, tone: { expected: 2, heard: 2, match: true } },
			{ hanzi: '关', syl: 'guān', ok: true, tone: { expected: 1, heard: 1, match: true } },
			{ hanzi: '系', syl: 'xi', ok: true, tone: { expected: 5, heard: 4, match: false } }
		]);
		expect(out?.score).toBe(100);
	});

	it('Given_MeiGuanxiNeutralXi_When_Align_Then_XiHeard5MatchTrue', () => {
		expect(tones(meiguanxi, '没关系。', 'méi guānxi', meiGuanxiWav(tone(flat(220), 0.15)))).toEqual(
			[
				{ expected: 2, heard: 2, match: true },
				{ expected: 1, heard: 1, match: true },
				{ expected: 5, heard: 5, match: true }
			]
		);
	});

	it('Given_NoPcm_When_Align_Then_HeardNullOkUnchanged', () => {
		const out = alignScore(meiguanxi, '没关系。', 'méi guānxi', null);
		expect(out?.syllables.map((s) => s.ok)).toEqual([true, true, true]);
		expect(out?.syllables.map((s) => s.tone)).toEqual([
			{ expected: 2, heard: null, match: null },
			{ expected: 1, heard: null, match: null },
			{ expected: 5, heard: null, match: null }
		]);
	});

	it('Given_OmissionWord_When_Align_Then_ItsToneNull', () => {
		const az = azure([
			word('没', 'None', 100, [['没', 100, 500_000, 3_100_000]]),
			word('关系', 'Omission', 0, [
				['关', 90, 3_700_000, 2_700_000],
				['系', 90, 6_500_000, 4_000_000]
			])
		]);
		expect(tones(az, '没关系', 'méi guānxi', meiGuanxiWav(tone(glide(260, 160), 0.4)))).toEqual([
			{ expected: 2, heard: 2, match: true },
			{ expected: 1, heard: null, match: null },
			{ expected: 5, heard: null, match: null }
		]);
	});

	it('Given_WordWithoutSyllables_When_Align_Then_ToneHeardNull', () => {
		const spy = vi.spyOn(pitch, 'pitchFrames');
		const az = azure([
			word('没', 'None', 100, [['没', 100, 500_000, 3_100_000]]),
			word('关系', 'Mispronunciation', 50)
		]);
		expect(tones(az, '没关系', 'méi guānxi', meiGuanxiWav(tone(glide(260, 160), 0.4)))).toEqual([
			{ expected: 2, heard: 2, match: true },
			{ expected: 1, heard: null, match: null },
			{ expected: 5, heard: null, match: null }
		]);
		for (const [, , span] of spy.mock.calls) {
			expect(Number.isFinite(span.from) && Number.isFinite(span.to)).toBe(true);
		}
		expect(spy).toHaveBeenCalledTimes(1);
		spy.mockRestore();
	});

	it('Given_NihaoHeard2_3_When_Align_Then_BothMatch', () => {
		const az = azure([
			word('你好', 'None', 95, [
				['你', 95, 500_000, 3_000_000],
				['好', 95, 3_600_000, 4_000_000]
			])
		]);
		const wav = concatAt(
			[
				{ at: ticks(0.05), samples: tone(glide(180, 260), 0.3) },
				{ at: ticks(0.36), samples: tone(dip(180, 130, 170), 0.4) }
			],
			ticks(0.9)
		);
		expect(tones(az, '你好', 'nǐ hǎo', wav)).toEqual([
			{ expected: 3, heard: 2, match: true },
			{ expected: 3, heard: 3, match: true }
		]);
	});
});
