import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SECRET_NAME = /AZURE_SPEECH|PUBLIC_AZURE/;
const isTest = (f: string) => /\.(test|spec)\.[jt]s$/.test(f);

const hits = (root: string) =>
	readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((e) => e.isFile() && !isTest(e.name))
		.map((e) => join(e.parentPath, e.name))
		.filter((f) => SECRET_NAME.test(readFileSync(f, 'utf8')));

describe('client source', () => {
	it('Given_Src_When_Scanned_Then_NoAzureSpeechKeyName', () => {
		expect(hits('src')).toEqual([]);
	});
});
