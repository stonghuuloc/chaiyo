import { splitSyllables } from '../content/derive/pinyin';
import { alignScore, referenceHanzi, type Azure as AzureResult } from './align';
import { readWav } from './wav-read';

const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type'
};

const reply = (body: unknown, status: number) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'content-type': 'application/json' }
	});

const AZURE_TIMEOUT_MS = 10_000;

export type SpeechDeps = {
	uid(auth: string | null): Promise<string | null>;
	key: string | undefined;
	region: string | undefined;
	fetch: typeof fetch;
};

type Azure = { key: string; region: string; fetch: typeof fetch };

const azureError = (e: unknown) =>
	e instanceof DOMException && e.name === 'TimeoutError' ? 'azure timeout' : 'azure network';

async function callAzure(f: typeof fetch, url: string, init: RequestInit) {
	let res: Response;
	try {
		res = await f(url, { ...init, signal: AbortSignal.timeout(AZURE_TIMEOUT_MS) });
	} catch (e) {
		return { fail: reply({ error: azureError(e) }, 502) };
	}
	if (!res.ok) return { fail: reply({ error: `azure ${res.status}` }, 502) };
	try {
		return { body: (await res.json()) as unknown };
	} catch (e) {
		return {
			fail: reply({ error: e instanceof SyntaxError ? 'azure bad body' : azureError(e) }, 502)
		};
	}
}

const MAX_AUDIO = 1_048_576;
const MAX_BODY = MAX_AUDIO + 65_536;
const AUDIO_TYPES = ['audio/wav', 'audio/ogg'];
const MAX_TEXT = 200;

type Input = { audio: File; hanzi: string; pinyin: string };

const text = (v: FormDataEntryValue | null) =>
	typeof v === 'string' && v.trim() && v.length <= MAX_TEXT ? v : null;

async function readInput(req: Request): Promise<Input | Response> {
	const length = Number(req.headers.get('content-length') ?? NaN);
	if (!Number.isSafeInteger(length) || length < 0) return reply({ error: 'length required' }, 411);
	if (length > MAX_BODY) return reply({ error: 'too large' }, 413);
	const form = await req.formData().catch(() => null);
	if (!form) return reply({ error: 'bad request' }, 400);
	const audio = form.get('audio');
	const hanzi = text(form.get('hanzi'));
	const pinyin = text(form.get('pinyin'));
	if (!(audio instanceof File) || !hanzi || !pinyin) return reply({ error: 'bad request' }, 400);
	if (!AUDIO_TYPES.some((t) => audio.type.startsWith(t)))
		return reply({ error: 'unsupported audio' }, 415);
	if (audio.size > MAX_AUDIO) return reply({ error: 'too large' }, 413);
	return { audio, hanzi, pinyin };
}

const base64Json = (value: unknown) =>
	btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))));

const azureContentType = (type: string) =>
	type.startsWith('audio/ogg')
		? 'audio/ogg; codecs=opus'
		: 'audio/wav; codecs=audio/pcm; samplerate=16000';

async function score(az: Azure, input: Input) {
	const ref = referenceHanzi(input.hanzi);
	if (!ref.length || !splitSyllables(input.pinyin, ref.length).aligned)
		return reply({ error: 'unaligned' }, 400);
	const audio = await input.audio.arrayBuffer();
	const r = await callAzure(
		az.fetch,
		`https://${az.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=zh-CN&format=detailed`,
		{
			method: 'POST',
			headers: {
				'Ocp-Apim-Subscription-Key': az.key,
				'Content-Type': azureContentType(input.audio.type),
				'Pronunciation-Assessment': base64Json({
					ReferenceText: ref.join(''),
					GradingSystem: 'HundredMark',
					Granularity: 'Phoneme',
					Dimension: 'Comprehensive',
					EnableMiscue: true
				})
			},
			body: audio
		}
	);
	if (r.fail) return r.fail;
	const result = r.body as AzureResult;
	const scored =
		result.RecognitionStatus === 'Success'
			? alignScore(
					result,
					input.hanzi,
					input.pinyin,
					input.audio.type.startsWith('audio/wav') ? readWav(audio) : null
				)
			: null;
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
	const input = await readInput(req);
	if (input instanceof Response) return input;
	return score(az, input);
}
