import { splitSyllables } from '../content/derive/pinyin';

const CJK = /[㐀-鿿]/;

export function scorable(hanzi: string, pinyin: string) {
	const chars = [...hanzi].filter((c) => CJK.test(c));
	return chars.length > 0 && splitSyllables(pinyin, chars.length).aligned;
}
