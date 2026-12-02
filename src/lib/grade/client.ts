import { z } from 'zod';
import type { GradeInput } from './handler';
import { LABEL, type GradeResult } from './rubric';

export type GradeOutcome =
	{ ok: true; result: GradeResult } | { ok: false; reason: 'limit' | 'failed' };

export type Invoke = (
	body: GradeInput
) => Promise<{ data: unknown; error: (Error & { context?: unknown }) | null }>;

const Result = z.object({
	sentences: z.array(z.object({ text: z.string(), ok: z.boolean(), feedback_vi: z.string() })),
	score: z.number(),
	label: z.literal(LABEL)
});

export async function gradeDoan(invoke: Invoke, input: GradeInput): Promise<GradeOutcome> {
	try {
		const { data, error } = await invoke(input);
		if (error) {
			const status = error.context instanceof Response ? error.context.status : 0;
			return { ok: false, reason: status === 429 ? 'limit' : 'failed' };
		}
		const result = Result.safeParse(data);
		return result.success ? { ok: true, result: result.data } : { ok: false, reason: 'failed' };
	} catch {
		return { ok: false, reason: 'failed' };
	}
}

const Graded = z.object({ score: z.number(), feedback_vi: z.string() });

const NoiResult = z.object({
	transcript: z.string(),
	pronunciation: z.number(),
	fluency: z.number(),
	rubric: z.object({ task: Graded, grammar: Graded, vocab: Graded, length: Graded }),
	points: z.array(z.object({ text: z.string(), hit: z.boolean() })),
	feedback_vi: z.string(),
	label: z.literal(LABEL)
});

export type NoiResult = z.infer<typeof NoiResult>;
export type NoiInput = { audio: Blob; level: number; prompt: string };
export type NoiOutcome =
	{ ok: true; result: NoiResult } | { ok: false; reason: 'limit' | 'unheard' | 'failed' };

export type InvokeForm = (
	body: FormData
) => Promise<{ data: unknown; error: (Error & { context?: unknown }) | null }>;

export async function gradeNoi(invoke: InvokeForm, input: NoiInput): Promise<NoiOutcome> {
	const body = new FormData();
	body.set('kind', 'noi');
	body.set('level', String(input.level));
	body.set('prompt', input.prompt);
	body.set('audio', input.audio, 'noi.wav');
	try {
		const { data, error } = await invoke(body);
		if (error) {
			const status = error.context instanceof Response ? error.context.status : 0;
			return {
				ok: false,
				reason: status === 429 ? 'limit' : status === 422 ? 'unheard' : 'failed'
			};
		}
		const result = NoiResult.safeParse(data);
		return result.success ? { ok: true, result: result.data } : { ok: false, reason: 'failed' };
	} catch {
		return { ok: false, reason: 'failed' };
	}
}
