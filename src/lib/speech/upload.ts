import type { AudioType } from './azure';

export const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type'
};

export const reply = (body: unknown, status: number) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'content-type': 'application/json' }
	});

export const MAX_AUDIO = 1_048_576;
export const MAX_BODY = MAX_AUDIO + 65_536;
const AUDIO_TYPES: AudioType[] = ['audio/wav', 'audio/ogg'];
const MAX_TEXT = 200;

export type Upload = { audio: File; type: AudioType; values: Record<string, string> };

const text = (v: FormDataEntryValue | null) =>
	typeof v === 'string' && v.trim() && v.length <= MAX_TEXT ? v : null;

export async function readAudio(req: Request, fields: string[]): Promise<Upload | Response> {
	const length = Number(req.headers.get('content-length') ?? NaN);
	if (!Number.isSafeInteger(length) || length < 0) return reply({ error: 'length required' }, 411);
	if (length > MAX_BODY) return reply({ error: 'too large' }, 413);
	const form = await req.formData().catch(() => null);
	if (!form) return reply({ error: 'bad request' }, 400);
	const audio = form.get('audio');
	const values: Record<string, string> = {};
	for (const f of fields) {
		const v = text(form.get(f));
		if (!v) return reply({ error: 'bad request' }, 400);
		values[f] = v;
	}
	if (!(audio instanceof File)) return reply({ error: 'bad request' }, 400);
	const type = AUDIO_TYPES.find((t) => audio.type.startsWith(t));
	if (!type) return reply({ error: 'unsupported audio' }, 415);
	if (audio.size > MAX_AUDIO) return reply({ error: 'too large' }, 413);
	return { audio, type, values };
}
