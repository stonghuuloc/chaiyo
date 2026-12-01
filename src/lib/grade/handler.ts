import { z } from 'zod';
import type { Model } from './anthropic';
import { PROMPTS } from './prompts';
import { parseRubric, rubricRequest, splitSentences } from './rubric';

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

export async function handleGrade(
	req: Request,
	o: {
		uid(auth: string | null): Promise<string | null>;
		level(learnerId: string): Promise<number | null>;
		take(learnerId: string): Promise<boolean>;
		model: Model | null;
	}
): Promise<Response> {
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
	const learnerId = await o.uid(req.headers.get('authorization'));
	if (!learnerId) return reply({ error: 'unauthorized' }, 401);
	if (!o.model) return reply({ error: 'grade not configured' }, 503);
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
