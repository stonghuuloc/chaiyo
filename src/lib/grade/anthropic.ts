const MESSAGES_URL = 'https://api.anthropic.com/v1/messages';

export type Model = (body: unknown) => Promise<string>;

type Reply = { stop_reason?: string; content?: { type: string; text?: string }[] };

export function anthropicModel(o: { apiKey: string; fetch?: typeof globalThis.fetch }): Model {
	return async (body) => {
		let res: Response;
		let json: Reply;
		try {
			res = await (o.fetch ?? fetch)(MESSAGES_URL, {
				method: 'POST',
				headers: {
					'x-api-key': o.apiKey,
					'anthropic-version': '2023-06-01',
					'content-type': 'application/json'
				},
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(20_000)
			});
			if (!res.ok) throw new Error(`anthropic: ${res.status}`);
			json = await res.json();
		} catch (e) {
			const known = e instanceof Error && /^anthropic: \d+$/.test(e.message);
			throw new Error(known ? e.message : 'anthropic: network');
		}
		if (json.stop_reason !== 'end_turn') throw new Error(`anthropic: ${json.stop_reason}`);
		const text = json.content?.find((b) => b.type === 'text')?.text;
		if (text === undefined) throw new Error('anthropic: no text');
		return text;
	};
}

export function anthropicFromEnv(env: (k: string) => string | undefined): Model | null {
	const apiKey = env('ANTHROPIC_API_KEY');
	return apiKey ? anthropicModel({ apiKey }) : null;
}
