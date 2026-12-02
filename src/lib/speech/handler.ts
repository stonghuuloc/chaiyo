import { splitSyllables } from '../content/derive/pinyin';
import { alignScore, referenceHanzi } from './align';
import { assess, type AzureConfig } from './azure';
import { CORS, readAudio, reply, type Upload } from './upload';
import { readWav } from './wav-read';

const AZURE_TIMEOUT_MS = 10_000;

export type SpeechDeps = {
	uid(auth: string | null): Promise<string | null>;
	key: string | undefined;
	region: string | undefined;
	fetch: typeof fetch;
};

async function score(az: AzureConfig, input: Upload) {
	const { hanzi, pinyin } = input.values;
	const ref = referenceHanzi(hanzi);
	if (!ref.length || !splitSyllables(pinyin, ref.length).aligned)
		return reply({ error: 'unaligned' }, 400);
	const audio = await input.audio.arrayBuffer();
	let result;
	try {
		result = await assess(
			az,
			audio,
			input.type,
			ref.join(''),
			AbortSignal.timeout(AZURE_TIMEOUT_MS)
		);
	} catch (e) {
		return reply({ error: (e as Error).message }, 502);
	}
	const wav = input.audio.type.startsWith('audio/wav') ? readWav(audio) : null;
	const scored =
		result.RecognitionStatus === 'Success' ? alignScore(result, hanzi, pinyin, wav) : null;
	return scored ? reply(scored, 200) : reply({ error: 'no speech' }, 422);
}

export async function handleSpeech(req: Request, deps: SpeechDeps): Promise<Response> {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	if (!(await deps.uid(req.headers.get('authorization'))))
		return reply({ error: 'unauthorized' }, 401);
	if (!deps.key || !deps.region) return reply({ error: 'speech not configured' }, 503);
	const az = { key: deps.key, region: deps.region, fetch: deps.fetch };
	if (req.method !== 'POST') return reply({ error: 'method not allowed' }, 405);
	if (new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop() !== 'speech')
		return reply({ error: 'not found' }, 404);
	const input = await readAudio(req, ['hanzi', 'pinyin']);
	if (input instanceof Response) return input;
	return score(az, input);
}
