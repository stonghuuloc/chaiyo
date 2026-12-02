export type Sources = {
	pkg: string;
	strokeData: string;
	voices: string[];
	syllables: string;
	fontsCss: string;
	licenses: string[];
	scripts: string[];
};

const DATA_PACKAGE = /^@(iconify-json|fontsource(-variable)?)\//;
const NPM_PACKAGE = /\/npm\/([^@/]+)@/;
const FONT_FACE = /@font-face\s*\{([^}]*)\}/g;
const FONT_FAMILY = /font-family:\s*['"]?([^'";]+)/;
const SCRIPT_KEYS = [
	/github\.com\/([\w.-]+\/[\w.-]+)/g,
	/\b([\w.-]+\/[\w.-]+)\s+\((?:MIT|CC)/g,
	/\b(CC-CEDICT|CVDICT|Tatoeba)\b/g
];

const packages = (pkg: string) => {
	const { dependencies = {}, devDependencies = {} } = JSON.parse(pkg) as Record<
		string,
		Record<string, string> | undefined
	>;
	return Object.keys({ ...dependencies, ...devDependencies }).filter((n) => DATA_PACKAGE.test(n));
};

const families = (css: string) =>
	[...css.matchAll(FONT_FACE)].flatMap((f) => f[1].match(FONT_FAMILY)?.[1].trim() ?? []);

const scriptKeys = (text: string) => {
	const header = text.split(/^import /m)[0];
	return SCRIPT_KEYS.flatMap((re) => [...header.matchAll(re)].map((m) => m[1]));
};

export const inventory = (s: Sources) =>
	[
		...new Set([
			...packages(s.pkg),
			...(s.strokeData.match(NPM_PACKAGE)?.slice(1) ?? []),
			...s.voices,
			...(s.syllables ? [`syllables:${s.syllables}`] : []),
			...families(s.fontsCss),
			...s.licenses,
			...s.scripts.flatMap(scriptKeys)
		])
	].sort();
