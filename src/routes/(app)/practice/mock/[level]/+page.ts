import { error } from '@sveltejs/kit';
import { catalog } from '#lib/catalog/app.js';
import { CatalogError } from '#lib/catalog/index.js';
import { mocksFor } from '#lib/mock/index.js';
import type { MockMode } from '#lib/mock/run.js';
import type { Shell } from '#lib/shell/template.js';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, url }) => {
	const level = Number(params.level);
	const entry = mocksFor(level)[0];
	if (!entry) throw error(404, `no mock for HSK ${params.level}`);
	const mode: MockMode = url.searchParams.get('mode') === 'practice' ? 'practice' : 'exam';
	try {
		const { contentSha, mock } = await catalog.mock(entry.id);
		return { shell: { template: 'focus' } satisfies Shell, level, mode, contentSha, mock };
	} catch (e) {
		if (e instanceof CatalogError && e.code === 'not-found')
			throw error(404, `no mock ${entry.id}`);
		if (e instanceof CatalogError && e.code === 'offline') throw error(503, 'offline');
		throw e;
	}
};
