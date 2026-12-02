import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CAST } from '#lib/audio/cast.js';
import { SYLLABLE_VERSION } from '#lib/audio/version.js';
import { STROKE_DATA } from '#lib/components/hanzi-strokes.js';
import { CREDITS, stale, uncredited } from './credits.js';
import { inventory } from './inventory.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

const keys = inventory({
	pkg: read('package.json'),
	strokeData: STROKE_DATA,
	voices: Object.values(CAST.voices),
	syllables: SYLLABLE_VERSION,
	fontsCss: read('src', 'lib', 'styles', 'fonts.css'),
	licenses: readdirSync(join(root, 'static', 'licenses')),
	scripts: [read('scripts', 'build-dict.py'), read('scripts', 'gen-entries.py')]
});

describe('credits vs repo', () => {
	it('Given_Repo_When_Uncredited_Then_Empty', () => {
		expect(uncredited(keys, CREDITS)).toEqual([]);
	});

	it('Given_Repo_When_Stale_Then_Empty', () => {
		expect(stale(keys, CREDITS)).toEqual([]);
	});

	it('Given_Repo_Then_KnownKeysFound', () => {
		expect(keys).toEqual(
			[
				'@iconify-json/solar',
				'@fontsource/be-vietnam-pro',
				'@fontsource-variable/literata',
				'hanzi-writer-data',
				'zh-CN-XiaoxiaoNeural',
				'zh-CN-YunfengNeural',
				'syllables:pinyin-chart',
				'Literata',
				'Onest',
				'AR PL UKai CN',
				'ARPHICPL.TXT',
				'drkameleon/complete-hsk-vocabulary',
				'DucThanhNguyen/han-thong',
				'ph0ngp/hanviet-pinyin-wordlist',
				'CC-CEDICT',
				'CVDICT',
				'Tatoeba'
			].sort()
		);
	});
});
