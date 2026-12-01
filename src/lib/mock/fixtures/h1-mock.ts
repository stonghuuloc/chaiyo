import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseContent } from '../../content/parse';
import type { Mock } from '../../content/schemas';

export function h1Mock(): Mock {
	const path = 'hsk1/h1-mock-1.yaml';
	const result = parseContent(
		'Mock',
		path,
		readFileSync(resolve(process.cwd(), 'content/mock', path), 'utf8')
	);
	if (!result.ok) throw new Error(JSON.stringify(result.errors));
	return result.value as Mock;
}
