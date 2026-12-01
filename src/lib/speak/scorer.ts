import type { Score, ScoredSyllable } from '../speech/align';

export type { Score, ScoredSyllable };
export type ScoreRef = { hanzi: string; pinyin: string };
export type Scorer = { score(audio: Blob, ref: ScoreRef): Promise<Score> };
export type SpeechSession = { token: string; region: string; expiresAt: string };

export type Invoke = (
	name: string,
	opts: { body?: FormData; method?: 'POST' }
) => Promise<{ data: unknown; error: { message: string; context?: unknown } | null }>;

export class ScoreFailed extends Error {
	constructor(readonly status: number) {
		super(`speech ${status}`);
		this.name = 'ScoreFailed';
	}
}

const statusOf = (context: unknown) => (context instanceof Response ? context.status : 0);

async function call<T>(invoke: Invoke, name: string, opts: Parameters<Invoke>[1]) {
	const { data, error } = await invoke(name, opts);
	if (error) throw new ScoreFailed(statusOf(error.context));
	return data as T;
}

export function functionScorer(invoke: Invoke): Scorer {
	return {
		score(audio, ref) {
			const body = new FormData();
			body.set('audio', audio);
			body.set('hanzi', ref.hanzi);
			body.set('pinyin', ref.pinyin);
			return call<Score>(invoke, 'speech', { body });
		}
	};
}

export const speechSession = (invoke: Invoke) =>
	call<SpeechSession>(invoke, 'speech/token', { method: 'POST' });

export function fakeScorer(outcome: Score | Error) {
	const calls: { audio: Blob; ref: ScoreRef }[] = [];
	const scorer: Scorer = {
		async score(audio, ref) {
			calls.push({ audio, ref });
			if (outcome instanceof Error) throw outcome;
			return outcome;
		}
	};
	return Object.assign(scorer, { calls });
}
