import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MOCK } from '../../../prototype/data/mock-h1.js';
import { MOCKS } from '../mock';
import { parseContent } from './parse';
import type { Mock } from './schemas';

const dir = resolve(process.cwd(), 'content/mock');

const read = (path: string): Mock => {
	const result = parseContent('Mock', path, readFileSync(resolve(dir, path), 'utf8'));
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	return result.value as Mock;
};

const load = () => read('hsk1/h1-mock-1.yaml');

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

describe('MOCKS', () => {
	it('Given_MocksIndex_When_ComparedToContentDir_Then_SameIdsLevelsCounts', () => {
		const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
			.filter((f) => f.endsWith('.yaml'))
			.sort();
		const fromDir = files.map(read).map((m) => ({
			id: m.id,
			level: m.level,
			items: m.sections.flatMap((s) => s.parts.flatMap((p) => p.items)).length,
			minutes: m.sections.reduce((n, s) => n + s.minutes, 0)
		}));
		expect(MOCKS).toEqual(fromDir);
	});
});
