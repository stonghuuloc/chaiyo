import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOCK } from '../../../prototype/data/mock-h1.js';
import { parseContent } from './parse';
import type { Mock } from './schemas';

const file = resolve(process.cwd(), 'content/mock/hsk1/h1-mock-1.yaml');

const load = (): Mock => {
	const result = parseContent('Mock', 'h1-mock-1.yaml', readFileSync(file, 'utf8'));
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	return result.value as Mock;
};

describe('h1-mock-1.yaml', () => {
	it('Given_Yaml_When_ComparedToPrototype_Then_SameSections', () => {
		const { kind, title, ...rest } = load();
		expect([kind, title]).toEqual(['mock', 'Đề 1']);
		expect(rest).toEqual(MOCK);
	});

	it('Given_Yaml_Then_2Sections8Parts40Items', () => {
		const mock = load();
		const parts = mock.sections.flatMap((s) => s.parts);
		expect(mock.sections.map((s) => [s.key, s.minutes, s.plays])).toEqual([
			['nghe', 12, 2],
			['doc', 20, undefined]
		]);
		expect(parts).toHaveLength(8);
		expect(parts.flatMap((p) => p.items)).toHaveLength(40);
	});
});
