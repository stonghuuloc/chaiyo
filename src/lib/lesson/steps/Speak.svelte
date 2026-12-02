<script module lang="ts">
	export const kind = 'speak';
	export type Step = {
		kind: 'speak';
		id: string;
		ask: string;
		title: string;
		hanzi?: string;
		pinyin?: string;
		meaning?: string;
		answer?: { hanzi: string; pinyin: string; meaning: string };
		rubric?: string[];
	};
</script>

<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { BARS, clock, held, MAX_HOLD_MS, push } from '../../speak/hold';
	import { liveScorer } from '../../speak/live';
	import { openMic, type Mic } from '../../speak/mic';
	import { scorable } from '../../speak/scorable';
	import { ScoreFailed, type Score, type ScoreRef } from '../../speak/scorer';
	import { toWav } from '../../speak/wav';
	import type { StepProps } from '../types';

	let { step, cta, next }: StepProps<Step> = $props();

	const SCORE_TIMEOUT_MS = 15_000;

	const src = $derived(step.answer ?? step);
	const ref = $derived(
		src.hanzi && src.pinyin && scorable(src.hanzi, src.pinyin)
			? { hanzi: src.hanzi, pinyin: src.pinyin }
			: null
	);
	const free = $derived(step.answer !== undefined || step.rubric !== undefined);
	const toneName = (n: number) => (n === 5 ? m.chy57s3_tone_neutral() : m.chy57s3_tone_n({ n }));

	let phase = $state<
		'idle' | 'opening' | 'live' | 'short' | 'blocked' | 'scoring' | 'failed' | 'done'
	>('idle');
	let result = $state<Score | null>(null);
	let failure = $state<'failed' | 'unheard'>('failed');
	let levels = $state<number[]>(Array(BARS).fill(0));
	let elapsed = $state(0);

	let session = 0;
	let mic: Mic | undefined;
	let micOnAt: number | null = null;
	let raf = 0;

	function tick() {
		if (!mic || micOnAt === null) return;
		levels = push(levels, mic.level());
		elapsed = performance.now() - micOnAt;
		if (elapsed >= MAX_HOLD_MS) release();
		else raf = requestAnimationFrame(tick);
	}

	async function press() {
		if (phase !== 'idle' && phase !== 'short' && phase !== 'failed') return;
		const me = ++session;
		phase = 'opening';
		let opened: Mic;
		try {
			opened = await openMic({ record: ref !== null });
		} catch {
			if (me === session) phase = 'blocked';
			return;
		}
		if (me !== session) {
			opened.close();
			return;
		}
		mic = opened;
		micOnAt = performance.now();
		elapsed = 0;
		levels = Array(BARS).fill(0);
		phase = 'live';
		raf = requestAnimationFrame(tick);
	}

	function release() {
		if (phase !== 'opening' && phase !== 'live') return;
		cancelAnimationFrame(raf);
		session += 1;
		const state = held(micOnAt, performance.now());
		const taken = state === 'done' && ref ? mic?.stop() : undefined;
		mic?.close();
		mic = undefined;
		micOnAt = null;
		if (taken && ref) void finish(taken, ref);
		else phase = state;
	}

	async function finish(taken: Promise<Blob | null>, target: ScoreRef) {
		const me = session;
		phase = 'scoring';
		result = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const late = new Promise<never>((_, reject) => {
			timer = setTimeout(() => reject(new Error('timeout')), SCORE_TIMEOUT_MS);
		});
		const run = async () => {
			const audio = await taken;
			if (!audio) throw new Error('no audio');
			return liveScorer.score(await toWav(audio), target);
		};
		try {
			const scored = await Promise.race([run(), late]);
			if (me !== session) return;
			result = scored;
			phase = 'done';
		} catch (e) {
			if (me !== session) return;
			failure = e instanceof ScoreFailed && e.status === 422 ? 'unheard' : 'failed';
			phase = 'failed';
		} finally {
			clearTimeout(timer);
		}
	}

	$effect(() => {
		if (phase === 'done') {
			cta({
				label: m.lesson_continue(),
				caret: true,
				hint: '',
				onclick: () => next()
			});
			return;
		}
		if (phase === 'blocked') {
			cta({ label: m.lesson_speak_skip(), onclick: () => next() });
			return;
		}
		if (phase === 'scoring') {
			cta({ label: m.lesson_speak_hold(), hint: '', disabled: true, onclick: () => {} });
			return;
		}
		cta({
			label: phase === 'live' ? m.lesson_speak_release() : m.lesson_speak_hold(),
			hint: '',
			hold: { onpress: press, onrelease: release },
			onclick: () => {}
		});
	});

	$effect(() => () => {
		session += 1;
		cancelAnimationFrame(raf);
		mic?.close();
		mic = undefined;
		micOnAt = null;
	});
</script>

<p class="mt-5 text-label text-pencil">
	{step.ask}
</p>
<h2 class="mt-1 font-display text-headline">{step.title}</h2>

{#if step.hanzi}
	<div class="mt-5 rounded-action border border-ruled-line bg-white/40 p-5 text-center">
		<p class="font-hanzi text-[40px]">{step.hanzi}</p>
		{#if step.pinyin}<p class="mt-1 text-title text-graphite">{step.pinyin}</p>{/if}
		{#if step.meaning}<p class="mt-1 text-label text-faint-pencil">{step.meaning}</p>{/if}
	</div>
{/if}

<div
	class="mt-5 min-h-24 rounded-action border border-dashed border-ruled-line p-4"
	aria-live="polite"
	data-rec
>
	{#if phase === 'opening'}
		<p class="text-center text-label text-graphite">{m.lesson_speak_opening()}</p>
	{:else if phase === 'live' || phase === 'done'}
		<div class="flex h-16 items-end justify-center gap-[3px]">
			{#each levels as l, i (i)}
				<i class="w-1 rounded-pill bg-lantern-red" data-bar style="height:{3 + l * 58}px"></i>
			{/each}
		</div>
		<p class="mt-2 text-center text-label text-graphite">
			<span data-timer>{clock(elapsed)}</span>
			{#if phase === 'live'}
				· {m.lesson_speak_listening()}{/if}
		</p>
		{#if phase === 'done' && result}
			<div class="mt-4 flex gap-2">
				{#each result.syllables as t, i (i)}
					<div
						class={[
							'relative min-w-0 flex-1 rounded-action px-1 pt-2.5 pb-2 text-center',
							t.ok
								? 'border border-ruled-line bg-white/40'
								: 'border-[1.5px] border-dashed border-pencil bg-shaded-paper'
						]}
						data-tile
						data-weak={!t.ok || undefined}
					>
						<span data-syl
							><span class="block font-hanzi text-[38px] leading-tight">{t.hanzi}</span>
							<b class="mt-0.5 block text-[15px] font-medium">{t.syl}</b></span
						>
						{#if t.ok}
							<span
								class="absolute top-1.5 right-1.5 grid size-[18px] place-items-center rounded-full bg-lantern-red text-white"
								data-check
								><svg class="size-3 fill-current" aria-hidden="true"
									><use href="#i-bold-check" /></svg
								></span
							>
						{/if}
					</div>
				{/each}
			</div>
			{#each result.syllables.filter((s) => s.tone?.match === false) as s, i (i)}
				<p class="mt-2 text-label text-graphite" data-tone>
					{m.chy57s3_tone_line({
						hanzi: s.hanzi,
						syl: s.syl,
						expected: toneName(s.tone!.expected),
						heard: toneName(s.tone!.heard!)
					})}
				</p>
			{/each}
			<p class="mt-3 text-center text-[15px] text-graphite" data-count>
				<b class="font-semibold text-ink"
					>{m.chy57s2_count({
						ok: result.syllables.filter((s) => s.ok).length,
						total: result.syllables.length
					})}</b
				>{m.chy57s2_estimate({ score: result.score })}
			</p>
			<p class="mt-1 text-center text-[12.5px] text-faint-pencil" data-note>
				{m.chy57s2_uncalibrated()}
			</p>
		{/if}
	{:else if phase === 'scoring'}
		<p class="text-center text-label text-graphite">{m.chy57s2_scoring()}</p>
	{:else if phase === 'failed'}
		<div class="text-center">
			<p class="text-label text-graphite">
				{failure === 'unheard' ? m.chy57s2_unheard() : m.chy57s2_failed()}
			</p>
			<button
				type="button"
				class="mt-3 inline-flex min-h-11 items-center rounded-pill border border-ruled-line bg-white/50 px-4 text-[15px] font-medium"
				data-skip
				onclick={() => next()}>{m.lesson_speak_skip()}</button
			>
		</div>
	{:else if phase === 'short'}
		<p class="text-center text-label text-graphite">{m.lesson_speak_short()}</p>
	{:else if phase === 'blocked'}
		<p class="text-center text-label text-graphite">{m.lesson_speak_blocked()}</p>
	{:else}
		<p class="text-center text-label text-graphite">{m.lesson_speak_idle()}</p>
	{/if}
</div>

{#if free}
	{#if phase === 'done' || phase === 'blocked' || phase === 'failed'}
		<div class="mt-5 border-t border-ruled-line pt-4" data-reveal>
			<h3 class="font-sans text-label font-semibold text-pencil">
				{m.speak_reveal_title()}
			</h3>
			{#if step.answer}
				<p class="mt-2 font-hanzi text-[44px] leading-tight">{step.answer.hanzi}</p>
				<p class="mt-1 text-[18px] font-medium">
					{step.answer.pinyin} · {step.answer.meaning}
				</p>
			{:else}
				{#each step.rubric ?? [] as line, i (i)}
					<p class="mt-2 text-title">{line}</p>
				{/each}
			{/if}
		</div>
	{:else}
		<p class="mt-4 text-center text-label text-faint-pencil" data-pending>
			{m.speak_reveal_pending()}
		</p>
	{/if}
{/if}
