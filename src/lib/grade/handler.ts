import { z } from 'zod';
import type { AudioType, Az } from '../speech/azure';
import { readAudio } from '../speech/upload';
import type { Model } from './anthropic';
import { noiRequest, parseNoi } from './noi';
import { NOI_PROMPTS, PROMPTS } from './prompts';
import { LABEL, parseRubric, rubricRequest, splitSentences } from './rubric';

const CORS = {
	'access-control-allow-origin': '*',
	'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type'
};

const reply = (body: unknown, status: number) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { ...CORS, 'content-type': 'application/json' }
	});

const MAX_SENTENCES = 12;

export const GradeInput = z.object({
	kind: z.literal('doan'),
	level: z.number().int().min(1).max(6),
	prompt: z.enum(['weekend']),
	text: z.string().trim().min(1).max(400)
});

export type GradeInput = z.infer<typeof GradeInput>;

const NoiInput = z.object({
	kind: z.literal('noi'),
	level: z.coerce.number().int().min(1).max(6),
	prompt: z.string().refine((id) => Object.hasOwn(NOI_PROMPTS, id))
});

export type Assess = (audio: ArrayBuffer, type: AudioType, signal: AbortSignal) => Promise<Az>;

type Deps = {
	uid(auth: string | null): Promise<string | null>;
	level(learnerId: string): Promise<number | null>;
	take(learnerId: string): Promise<boolean>;
	model: Model | null;
	assess: Assess | null;
};

const AZURE_TIMEOUT_MS = 15_000;

async function gradeNoi(req: Request, learnerId: string, model: Model, o: Deps) {
	if (!o.assess) return reply({ error: 'speech not configured' }, 503);
	const up = await readAudio(req, ['kind', 'level', 'prompt']);
	if (up instanceof Response) return up;
	const input = NoiInput.safeParse(up.values);
	if (!input.success) return reply({ error: 'input' }, 400);
	const prompt = NOI_PROMPTS[input.data.prompt];
	const taken = await o.take(learnerId).catch(() => undefined);
	if (taken === undefined) return reply({ error: 'grade failed' }, 502);
	if (!taken) return reply({ error: 'limit' }, 429);
	let az: Az;
	try {
		az = await o.assess(
			await up.audio.arrayBuffer(),
			up.type,
			AbortSignal.timeout(AZURE_TIMEOUT_MS)
		);
	} catch (e) {
		console.error('grade azure failed:', e instanceof Error ? e.message : String(e));
		return reply({ error: 'grade failed' }, 502);
	}
	const best = az.NBest?.[0];
	const transcript = az.DisplayText?.trim();
	if (az.RecognitionStatus !== 'Success' || !best || !transcript)
		return reply({ error: 'no speech' }, 422);
	const raw = await model(noiRequest({ prompt, transcript })).catch((e: unknown) => {
		console.error('grade model failed:', e instanceof Error ? e.message : String(e));
		return null;
	});
	const graded = raw === null ? null : parseNoi(raw, prompt);
	if (!graded) return reply({ error: 'grade failed' }, 502);
	return reply(
		{
			transcript,
			pronunciation: Math.round(best.PronScore),
			fluency: Math.round(best.FluencyScore ?? 0),
			...graded,
			label: LABEL
		},
		200
	);
}

export async function handleGrade(req: Request, o: Deps): Promise<Response> {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	const learnerId = await o.uid(req.headers.get('authorization'));
	if (!learnerId) return reply({ error: 'unauthorized' }, 401);
	if (!o.model) return reply({ error: 'grade not configured' }, 503);
	if (req.headers.get('content-type')?.startsWith('multipart/form-data'))
		return gradeNoi(req, learnerId, o.model, o);
	const input = GradeInput.safeParse(await req.json().catch(() => null));
	if (!input.success) return reply({ error: 'input' }, 400);
	const { prompt, text } = input.data;
	if (input.data.level < 3) return reply({ error: 'level' }, 403);
	const serverLevel = await o.level(learnerId).catch(() => undefined);
	if (serverLevel === undefined) return reply({ error: 'grade failed' }, 502);
	const level = Math.min(input.data.level, serverLevel ?? 0);
	if (level < 3) return reply({ error: 'level' }, 403);
	const sentences = splitSentences(text);
	if (sentences.length === 0 || sentences.length > MAX_SENTENCES)
		return reply({ error: 'input' }, 400);
	const taken = await o.take(learnerId).catch(() => undefined);
	if (taken === undefined) return reply({ error: 'grade failed' }, 502);
	if (!taken) return reply({ error: 'limit' }, 429);
	const raw = await o
		.model(rubricRequest({ level, prompt: PROMPTS[prompt], sentences }))
		.catch((e: unknown) => {
			console.error('grade model failed:', e instanceof Error ? e.message : String(e));
			return null;
		});
	const result = raw === null ? null : parseRubric(raw, sentences);
	return result ? reply(result, 200) : reply({ error: 'grade failed' }, 502);
}
