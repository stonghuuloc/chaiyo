import { join } from 'node:path';
import { buildBundle } from '../../content/import/bundle';
import { importContent } from '../../content/import/import';
import { createMemorySink } from '../../content/import/sink';
import { fixtureRefs } from '../../content/lint/fixtures/refs';
import { CatalogError, type CatalogSource } from '../index';

export async function fixtureSource(): Promise<CatalogSource> {
	const sink = createMemorySink();
	const res = await importContent(join(__dirname, '../../content/import/fixtures/ok'), sink, {
		refs: fixtureRefs
	});
	if ('errors' in res) throw new Error(JSON.stringify(res.errors));
	const content = sink.content;
	if (!content) throw new Error('fixture import wrote no content');
	const bundles = new Map(content.lessons.map((l) => [l.id, buildBundle(content, l.id)]));
	const mocks = new Map(content.mocks.map((m) => [m.id, m]));
	const texts = new Map(content.mockText.map((t) => [t.mockId, t]));
	return {
		current: async () => content.sha,
		bundle: async (sha, id) => {
			if (sha !== content.sha) throw new CatalogError('malformed', id);
			const bundle = bundles.get(id);
			if (!bundle) throw new CatalogError('not-found', id);
			return bundle;
		},
		mock: async (sha, id) => {
			if (sha !== content.sha) throw new CatalogError('malformed', id);
			const mock = mocks.get(id);
			if (!mock) throw new CatalogError('not-found', id);
			const text = texts.get(id);
			return { sha, mock, sentences: text?.sentences ?? [], thin: text?.thin ?? [] };
		}
	};
}
