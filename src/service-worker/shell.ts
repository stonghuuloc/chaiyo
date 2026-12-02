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

const SHELL_PREFIX = 'shell-';

// Open older windows still fetch their own build's files: keep the shell cache created just before the current one.
export function staleCaches(keys: string[], current: string, keep: string[]): string[] {
	const shells = keys.filter((k) => k.startsWith(SHELL_PREFIX));
	const i = shells.indexOf(current);
	const previous = i > 0 ? shells[i - 1] : undefined;
	return keys.filter((k) => k !== current && k !== previous && !keep.includes(k));
}
