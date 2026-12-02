import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { r2Bucket } from '../src/lib/audio-renderer/r2';
import { parseContent } from '../src/lib/content/parse';
import type { Mock } from '../src/lib/content/schemas';
import { mediaKeys } from '../src/lib/mock/media';

const root = resolve(process.argv[2] ?? '.');
const file = 'content/mock/hsk1/h1-mock-1.yaml';

if (existsSync('.env')) process.loadEnvFile('.env');
const env: Record<string, string> = {};
for (const name of [
	'R2_ACCOUNT_ID',
	'R2_AUDIO_BUCKET',
	'R2_AUDIO_ACCESS_KEY_ID',
	'R2_AUDIO_SECRET_ACCESS_KEY'
]) {
	env[name] = process.env[name] ?? '';
	if (!env[name]) {
		console.error(`${name} is missing or empty (set it in .env)`);
		process.exit(2);
	}
}

const parsed = parseContent('Mock', file, readFileSync(file, 'utf8'));
if (!parsed.ok) {
	console.error(JSON.stringify(parsed.errors));
	process.exit(1);
}
const keys = mediaKeys(parsed.value as Mock);
const missing = keys.filter((k) => !existsSync(join(root, k.src)));
if (missing.length) {
	for (const k of missing) console.error(`missing ${join(root, k.src)}`);
	process.exit(1);
}

const bucket = r2Bucket({
	accountId: env.R2_ACCOUNT_ID,
	bucket: env.R2_AUDIO_BUCKET,
	accessKeyId: env.R2_AUDIO_ACCESS_KEY_ID,
	secretAccessKey: env.R2_AUDIO_SECRET_ACCESS_KEY
});
const tmp = mkdtempSync(join(tmpdir(), 'mock-media-'));
try {
	for (const k of keys) {
		let body = join(root, k.src);
		if (k.type === 'image/png') {
			const out = join(tmp, k.key.replaceAll('/', '_'));
			execFileSync(
				'python3',
				[
					'-c',
					'import sys; from img_compress import compress_png; compress_png(*sys.argv[1:])',
					body,
					out
				],
				{ cwd: resolve('scripts'), stdio: 'inherit' }
			);
			body = out;
		}
		await bucket.put(k.key, new Uint8Array(readFileSync(body)), k.type);
		console.log(`put ${k.key}`);
	}
} finally {
	rmSync(tmp, { recursive: true, force: true });
}
console.log(`${keys.length} files in ${env.R2_AUDIO_BUCKET}`);
