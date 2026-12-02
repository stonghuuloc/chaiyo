import { describe, expect, it, vi } from 'vitest';

const supa = vi.hoisted(() => ({
	functions: {
		invoke: vi.fn(async () => ({ data: { syllables: [], score: 74 }, error: null }))
	},
	from: vi.fn(),
	storage: { from: vi.fn() }
}));

vi.mock('#lib/supabase.js', () => ({ supabase: supa }));

import { liveScorer } from './live';

describe('liveScorer', () => {
	it('Given_Score_When_Called_Then_InvokesSpeechOnceNoTableNoStorage', async () => {
		// Arrange
		const wav = new Blob(['w'], { type: 'audio/wav' });

		// Act
		const r = await liveScorer.score(wav, { hanzi: '不客气。', pinyin: 'bú kèqi' });

		// Assert
		expect(r.score).toBe(74);
		expect(supa.functions.invoke).toHaveBeenCalledTimes(1);
		const [name, opts] = supa.functions.invoke.mock.calls[0] as unknown as [
			string,
			{ body: FormData }
		];
		expect(name).toBe('speech');
		expect(opts.body.get('audio')).toBeInstanceOf(Blob);
		expect(opts.body.get('hanzi')).toBe('不客气。');
		expect(supa.from).not.toHaveBeenCalled();
		expect(supa.storage.from).not.toHaveBeenCalled();
	});
});
