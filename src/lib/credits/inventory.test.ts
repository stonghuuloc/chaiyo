import { describe, expect, it } from 'vitest';
import { inventory, type Sources } from './inventory.js';

const empty: Sources = {
	pkg: '{}',
	strokeData: '',
	voices: [],
	syllables: '',
	fontsCss: '',
	licenses: [],
	scripts: []
};
const keys = (s: Partial<Sources>) => inventory({ ...empty, ...s });

describe('inventory', () => {
	it('Given_PkgWithIconAndFontAndOtherDeps_Then_OnlyIconAndFontNames', () => {
		const pkg = JSON.stringify({
			dependencies: { zod: '1', '@fontsource/noto-sans': '5' },
			devDependencies: {
				'@iconify-json/solar': '1',
				'@fontsource-variable/literata': '5',
				vite: '7'
			}
		});
		expect(keys({ pkg })).toEqual([
			'@fontsource-variable/literata',
			'@fontsource/noto-sans',
			'@iconify-json/solar'
		]);
	});

	it('Given_NoDepsField_Then_NoThrow', () => {
		expect(keys({ pkg: '{}' })).toEqual([]);
	});

	it('Given_StrokeDataUrl_Then_PackageName', () => {
		expect(keys({ strokeData: 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/' })).toEqual([
			'hanzi-writer-data'
		]);
	});

	it('Given_StrokeDataWithoutNpm_Then_NoKey', () => {
		expect(keys({ strokeData: 'https://example.com/strokes/' })).toEqual([]);
	});

	it('Given_VoicesSyllablesAndLicenses_Then_KeptAsIs', () => {
		expect(
			inventory({ ...empty, voices: ['v1', 'v2'], syllables: 'chart', licenses: ['OFL.txt'] })
		).toEqual(['OFL.txt', 'syllables:chart', 'v1', 'v2']);
	});

	it('Given_FontFaces_Then_Families', () => {
		const fontsCss = `@import 'x.css';
.a { font-family: 'Ignored'; }
@font-face {
	font-family: 'Literata';
	src: url(a.woff2);
}
@font-face { font-family: "AR PL UKai CN"; }
@font-face {
	font-family: Onest;
}`;
		expect(keys({ fontsCss })).toEqual(['AR PL UKai CN', 'Literata', 'Onest']);
	});

	it('Given_NoFontFace_Then_NoFamily', () => {
		expect(keys({ fontsCss: 'body { font-family: serif; }' })).toEqual([]);
	});

	it('Given_ScriptHeader_Then_ReposAndDatasetWords', () => {
		const script = `# Sources:
#   a.json  github.com/owner/repo-a (levels)  MIT
#   lines from other/repo.b (MIT), and x/y (CC BY-SA)
#   CC-CEDICT senses, CVDICT, Tatoeba (CC BY 2.0 FR)
import json`;
		expect(keys({ scripts: [script] })).toEqual([
			'CC-CEDICT',
			'CVDICT',
			'Tatoeba',
			'other/repo.b',
			'owner/repo-a',
			'x/y'
		]);
	});

	it('Given_ImportBeforeMention_Then_Ignored', () => {
		const script = `"""Doc"""
import os
# github.com/late/repo CVDICT`;
		expect(keys({ scripts: [script] })).toEqual([]);
	});
});
