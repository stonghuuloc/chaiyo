import { describe, expect, it } from 'vitest';
import { h1Mock } from './fixtures/h1-mock';
import { AUDIO_BASE } from '../audio/base';
import { mediaKeys } from './media';
import { createRun, picUrl } from './run';

const mock = h1Mock();
const keys = mediaKeys(mock);
const clips = keys.filter((k) => k.type === 'audio/mpeg');
const pics = keys.filter((k) => k.type === 'image/png');

describe('mock media keys', () => {
	it('Given_GeneratedClips_Then_UploadReadsGeneratorPaths', () => {
		expect(clips.map((clip) => clip.src)).toEqual(
			clips.map((clip) => `prototype/audio/${clip.key}`)
		);
	});

	it('Given_H1Mock_Then_20Clips_Q01ToQ20', () => {
		expect(clips).toHaveLength(20);
		expect(clips[0]).toEqual({
			src: `prototype/audio/${clips[0].key}`,
			key: 'mock/h1-mock-1/q01.mp3',
			type: 'audio/mpeg'
		});
		expect(clips[19].key).toBe('mock/h1-mock-1/q20.mp3');
	});

	it('Given_H1Mock_Then_PicKeys_Distinct', () => {
		expect(pics).toHaveLength(20);
		expect(new Set(pics.map((p) => p.key)).size).toBe(20);
	});

	it('Given_Feiji_Then_Key_WordsMockH1FeijiPng', () => {
		expect(pics.find((p) => p.key.endsWith('/feiji.png'))).toEqual({
			src: 'assets/words/mock-h1/feiji.png',
			key: 'words/mock-h1/feiji.png',
			type: 'image/png'
		});
	});

	it('Given_ClipKey_Equals_RunClip', () => {
		const runClips = createRun(mock, 'exam').items.flatMap((e) => (e.clip ? [e.clip] : []));
		expect(clips.map((c) => c.key)).toEqual(runClips.map((c) => `${c}.mp3`));
	});

	it('Given_PicKeys_Equal_RunPicUrls', () => {
		const items = createRun(mock, 'exam').items.filter((e) => e.pic);
		const urls = new Set(items.flatMap((e) => e.opts.map((o) => picUrl(mock.id, o))));
		expect([...urls].sort()).toEqual(pics.map((p) => `${AUDIO_BASE}/${p.key}`).sort());
	});
});
