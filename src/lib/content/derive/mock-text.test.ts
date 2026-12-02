import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseContent } from '../parse';
import type { Mock } from '../schemas';
import { parseDictionary } from './dictionary';
import { mockSentenceId, mockText } from './mock-text';

const mock = (() => {
	const result = parseContent(
		'Mock',
		'content/mock/hsk1/h1-mock-1.yaml',
		readFileSync('content/mock/hsk1/h1-mock-1.yaml', 'utf8')
	);
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	return result.value as Mock;
})();

const dict = (() => {
	const result = parseDictionary(
		'content/dictionary.json',
		JSON.parse(readFileSync('content/dictionary.json', 'utf8'))
	);
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	return result.value;
})();

const text = mockText(mock, dict);

describe('mockSentenceId', () => {
	it('joins the mock id and the text', () => {
		expect(mockSentenceId('h1-mock-1', '我在看书。')).toBe('h1-mock-1:我在看书。');
	});
});

describe('mockText', () => {
	it('Given_H1Mock_Then_SegJoinsToHanzi', () => {
		expect(text.mockId).toBe('h1-mock-1');
		expect(text.sentences.length).toBeGreaterThan(0);
		for (const s of text.sentences) expect(s.seg.join('')).toBe(s.hanzi);
	});

	it('Given_H1Mock_Then_IdsUnique', () => {
		const ids = text.sentences.map((s) => s.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('Given_PicKeys_Then_NoSentence', () => {
		expect(text.sentences.some((s) => s.id === 'h1-mock-1:feiji')).toBe(false);
		expect(text.sentences.some((s) => s.hanzi === 'feiji')).toBe(false);
	});

	it('Given_Reply6_Then_SharedOptsOnce', () => {
		expect(text.sentences.filter((s) => s.hanzi === '我叫大山。')).toHaveLength(1);
		expect(text.sentences.map((s) => s.hanzi)).toContain('我很好，谢谢。');
	});

	it('Given_Item21_Then_Sentence_我在看书', () => {
		const sentence = text.sentences.find((s) => s.hanzi === '我在看书。');
		expect(sentence?.id).toBe('h1-mock-1:我在看书。');
		expect(sentence?.seg.join('')).toBe('我在看书。');
	});

	it('Given_Wo_Then_ThinHasWo', () => {
		expect(text.thin.map((t) => t.hanzi)).toEqual(expect.arrayContaining(['我', '看', '书']));
	});

	it('Given_LatinOnlyWhy_Then_Skipped', () => {
		const small = {
			kind: 'mock',
			id: 'm-latin',
			level: 1,
			title: 'x',
			sections: [
				{
					key: 'doc',
					title: 'Đọc',
					minutes: 1,
					parts: [
						{
							type: 'star3',
							ask: 'a',
							items: [{ text: '你好', ans: '你好', why: 'chao lai', opts: ['你好', '再见'] }]
						}
					]
				}
			]
		} as unknown as Mock;
		const out = mockText(small, dict);
		expect(out.sentences.map((s) => s.hanzi)).toEqual(['你好', '再见']);
	});
});
