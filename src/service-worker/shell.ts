// Lesson bundles stay out of the precache: install stays small and opened lessons are cached on read.
export function appShell(paths: string[]): string[] {
	return paths.filter((p) => !p.startsWith('/content/'));
}

// ssr = false: every route ships the same document, so one cached page boots any URL offline.
export const APP_SHELL = '/today';

export async function cachedPage(
	cache: Pick<Cache, 'match'>,
	request: Request,
	shell: string
): Promise<Response | undefined> {
	return (await cache.match(request)) ?? (await cache.match(shell));
}

type Store = {
	keys(): Promise<string[]>;
	open(name: string): Promise<Pick<Cache, 'match' | 'put'>>;
};

const ACTIVE = 'active';

// Caches to delete on activate. Open windows still run the build that was active until now, so its
// shell cache stays; a worker that waited and never activated does not count as active.
export async function retired(
	store: Store,
	current: string,
	meta: string,
	audio: string
): Promise<string[]> {
	const cache = await store.open(meta);
	const previous = await (await cache.match(ACTIVE))?.text();
	await cache.put(ACTIVE, new Response(current));
	const keys = await store.keys();
	// No marker: builds before this one never wrote it, so keep every shell cache left by the base handler.
	const active = previous === undefined ? keys.filter((k) => k.startsWith('shell-')) : [previous];
	return keys.filter((k) => k !== current && ![audio, meta, ...active].includes(k));
}
