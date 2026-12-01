import { createClient } from '@supabase/supabase-js';
import { handleSpeech } from '#lib/speech/handler.js';

const client = createClient(
	Deno.env.get('SUPABASE_URL')!,
	Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

Deno.serve((req) =>
	handleSpeech(req, {
		async uid(auth) {
			const jwt = auth?.replace(/^Bearer /i, '');
			if (!jwt) return null;
			const { data } = await client.auth.getUser(jwt);
			return data.user?.id ?? null;
		},
		key: Deno.env.get('AZURE_SPEECH_KEY'),
		region: Deno.env.get('AZURE_SPEECH_REGION'),
		fetch,
		now: () => new Date()
	})
);
