import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? '.svelte-kit/output/client';
if (!existsSync(root)) {
	console.error(`check-client-secrets: ${root} missing, run pnpm build first`);
	process.exit(1);
}

const needles = ['AZURE_SPEECH', 'Ocp-Apim'];
const key = process.env.AZURE_SPEECH_KEY;
if (key) needles.push(key);

const leaks = readdirSync(root, { recursive: true, withFileTypes: true })
	.filter((e) => e.isFile())
	.map((e) => join(e.parentPath, e.name))
	.filter((f) => {
		const text = readFileSync(f, 'latin1');
		return needles.some((n) => text.includes(n));
	});

if (leaks.length) {
	console.error('check-client-secrets: Azure speech secret or header name in client output:');
	for (const f of leaks) console.error(`  ${f}`);
	process.exit(1);
}
console.log(`check-client-secrets: ok (${root})`);
