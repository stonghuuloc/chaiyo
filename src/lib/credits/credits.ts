import { CAST } from '#lib/audio/cast.js';

export type Group = 'icons' | 'data' | 'audio' | 'fonts';

export type Credit = {
	id: string;
	group: Group;
	name: string;
	licence: string;
	source: string;
	covers: readonly string[];
};

const voices = Object.values(CAST.voices);

export const CREDITS: readonly Credit[] = [
	{
		id: 'solar',
		group: 'icons',
		name: 'Solar icons (480 Design)',
		licence: 'CC BY 4.0',
		source: 'npmjs.com/package/@iconify-json/solar',
		covers: ['@iconify-json/solar']
	},
	{
		id: 'tatoeba',
		group: 'data',
		name: 'Tatoeba',
		licence: 'CC BY 2.0 FR',
		source: 'tatoeba.org',
		covers: ['Tatoeba']
	},
	{
		id: 'cc-cedict',
		group: 'data',
		name: 'CC-CEDICT',
		licence: 'CC BY-SA 4.0',
		source: 'mdbg.net/chinese/dictionary?page=cc-cedict',
		covers: ['CC-CEDICT']
	},
	{
		id: 'cvdict',
		group: 'data',
		name: 'CVDICT',
		licence: 'CC BY-SA 4.0',
		source: 'github.com/DucThanhNguyen/han-thong',
		covers: ['CVDICT', 'DucThanhNguyen/han-thong']
	},
	{
		id: 'hanzi-writer-data',
		group: 'data',
		name: 'Hanzi Writer data',
		licence: 'Arphic Public License',
		source: 'npmjs.com/package/hanzi-writer-data',
		covers: ['hanzi-writer-data']
	},
	{
		id: 'complete-hsk',
		group: 'data',
		name: 'Complete HSK Vocabulary',
		licence: 'MIT',
		source: 'github.com/drkameleon/complete-hsk-vocabulary',
		covers: ['drkameleon/complete-hsk-vocabulary']
	},
	{
		id: 'hanviet',
		group: 'data',
		name: 'Hán Việt pinyin wordlist',
		licence: 'MIT',
		source: 'github.com/ph0ngp/hanviet-pinyin-wordlist',
		covers: ['ph0ngp/hanviet-pinyin-wordlist']
	},
	{
		id: 'azure-tts',
		group: 'audio',
		name: 'Giọng đọc TTS (Azure)',
		licence: 'Microsoft Azure Speech, Product Terms',
		source: voices.join(', '),
		covers: voices
	},
	{
		id: 'yoyo',
		group: 'audio',
		name: 'Yoyo Chinese pinyin chart',
		licence: '© Yoyo Chinese, personal non-commercial use',
		source: 'yoyochinese.com',
		covers: ['syllables:pinyin-chart']
	},
	{
		id: 'tone-perfect',
		group: 'audio',
		name: 'Tone Perfect (FV3)',
		licence: 'CC BY-NC-SA',
		source: 'Michigan State University · tone.lib.msu.edu',
		covers: ['syllables:pinyin-chart']
	},
	{
		id: 'ar-pl-ukai',
		group: 'fonts',
		name: 'AR PL UKai',
		licence: 'Arphic Public License',
		source: '/licenses/ARPHICPL.TXT',
		covers: ['AR PL UKai CN', 'ARPHICPL.TXT']
	},
	{
		id: 'onest',
		group: 'fonts',
		name: 'Onest',
		licence: 'SIL OFL 1.1',
		source: 'fonts.google.com/specimen/Onest',
		covers: ['Onest']
	},
	{
		id: 'literata',
		group: 'fonts',
		name: 'Literata',
		licence: 'SIL OFL 1.1',
		source: 'npmjs.com/package/@fontsource-variable/literata',
		covers: ['Literata', '@fontsource-variable/literata']
	},
	{
		id: 'be-vietnam-pro',
		group: 'fonts',
		name: 'Be Vietnam Pro',
		licence: 'SIL OFL 1.1',
		source: 'npmjs.com/package/@fontsource/be-vietnam-pro',
		covers: ['@fontsource/be-vietnam-pro']
	}
];

type Covers = readonly Pick<Credit, 'covers'>[];

export const uncredited = (keys: readonly string[], credits: Covers) => {
	const covered = new Set(credits.flatMap((c) => c.covers));
	return [...new Set(keys)].filter((k) => !covered.has(k)).sort();
};

export const stale = (keys: readonly string[], credits: Covers) => {
	const found = new Set(keys);
	return [...new Set(credits.flatMap((c) => c.covers))].filter((k) => !found.has(k)).sort();
};
