export type Model = (body: unknown) => Promise<string>;

const RESPONSES_URL = 'https://opencode.ai/inference/go/v1/responses';
export const OPENCODE_MODEL = 'gpt-6-luna';

type Schema = { format?: { schema?: unknown } };
type Body = { system?: string; max_tokens?: number; messages: unknown[]; output_config?: Schema };
type Reply = {
	status?: string;
	output?: { type: string; content?: { type: string; text?: string }[] }[];
};

export function opencodeModel(o: { apiKey: string; fetch?: typeof globalThis.fetch }): Model {
	return async (raw) => {
		const body = raw as Body;
		const schema = body.output_config?.format?.schema;
		const res = await (o.fetch ?? fetch)(RESPONSES_URL, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${o.apiKey}`,
				'Content-Type': 'application/json',
				'x-opencode-session': crypto.randomUUID()
			},
			body: JSON.stringify({
				model: OPENCODE_MODEL,
				instructions: body.system,
				input: body.messages,
				max_output_tokens: body.max_tokens,
				store: false,
				text: { format: { type: 'json_schema', name: 'grade', schema, strict: true } }
			}),
			signal: AbortSignal.timeout(20_000)
		}).catch(() => null);
		if (!res) throw new Error('opencode: network');
		if (!res.ok) throw new Error(`opencode: ${res.status}`);
		const json: Reply | null = await res.json().catch(() => null);
		if (!json) throw new Error('opencode: bad body');
		if (json.status !== 'completed') throw new Error(`opencode: ${json.status ?? 'unknown'}`);
		const text = json.output
			?.filter((o) => o.type === 'message')
			.flatMap((o) => o.content ?? [])
			.find((c) => c.type === 'output_text')?.text;
		if (text === undefined) throw new Error('opencode: no text');
		return text;
	};
}

export function opencodeFromEnv(env: (k: string) => string | undefined): Model | null {
	const apiKey = env('OPENCODE_API_KEY');
	return apiKey ? opencodeModel({ apiKey }) : null;
}
