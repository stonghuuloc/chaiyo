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
