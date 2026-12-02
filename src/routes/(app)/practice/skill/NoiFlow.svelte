<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { NoiInput, NoiOutcome, NoiResult } from '#lib/grade/client.js';
	import type { Criterion } from '#lib/grade/noi.js';
	import { noiPrompts } from '#lib/grade/prompts.js';
	import type { Cta } from '#lib/lesson/types.js';
	import { BARS, clock, held, MAX_HOLD_MS, push } from '#lib/speak/hold.js';
	import { openMic, type Mic } from '#lib/speak/mic.js';
	import { toWav } from '#lib/speak/wav.js';
	import Button from '#lib/ui/Button.svelte';
	import HoldButton from '#lib/ui/HoldButton.svelte';

	let { level, grade }: { level: number; grade: (input: NoiInput) => Promise<NoiOutcome> } =
		$props();

	const GRADE_TIMEOUT_MS = 40_000;

	const prompts = $derived(noiPrompts(level));
	let index = $state(0);
	const prompt = $derived(prompts[index % prompts.length]);

	let phase = $state<
		'idle' | 'opening' | 'live' | 'short' | 'scoring' | 'result' | 'failed' | 'blocked'
	>('idle');
	let result = $state<NoiResult | null>(null);
	let failure = $state<'limit' | 'unheard' | 'failed'>('failed');
	let levels = $state<number[]>(Array(BARS).fill(0));
	let elapsed = $state(0);

	let session = 0;
	let mic: Mic | undefined;
	let micOnAt: number | null = null;
	let raf = 0;

	const criteria: [Criterion, () => string][] = [
		['task', () => m.chy58s2_task()],
		['grammar', () => m.chy58s2_grammar()],
		['vocab', () => m.chy58s2_vocab({ level })],
		['length', () => m.chy58s2_length()]
	];

	function tick() {
		if (!mic || micOnAt === null) return;
		levels = push(levels, mic.level());
		elapsed = performance.now() - micOnAt;
		if (elapsed >= MAX_HOLD_MS) release();
		else raf = requestAnimationFrame(tick);
	}

	async function press() {
		if (phase !== 'idle' && phase !== 'short' && phase !== 'failed' && phase !== 'blocked') return;
		const me = ++session;
		phase = 'opening';
		let opened: Mic;
		try {
			opened = await openMic({ record: true });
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
		const taken = state === 'done' ? mic?.stop() : undefined;
		mic?.close();
		mic = undefined;
		micOnAt = null;
		if (taken) void finish(taken, prompt.id);
		else phase = 'short';
	}

	async function finish(taken: Promise<Blob | null>, id: string) {
		const me = session;
		phase = 'scoring';
		let timer: ReturnType<typeof setTimeout> | undefined;
		let audio: Blob | null = null;
		let wav: Blob | null = null;
		const late = new Promise<NoiOutcome>((resolve) => {
			timer = setTimeout(() => resolve({ ok: false, reason: 'failed' }), GRADE_TIMEOUT_MS);
		});
		const run = async (): Promise<NoiOutcome> => {
			audio = await taken;
			if (!audio) return { ok: false, reason: 'failed' };
			wav = await toWav(audio);
			return grade({ audio: wav, level, prompt: id });
		};
		try {
			const outcome = await Promise.race([run(), late]);
			if (me !== session) return;
			if (outcome.ok) {
				result = outcome.result;
				phase = 'result';
			} else {
				failure = outcome.reason;
				phase = 'failed';
			}
		} catch {
			if (me !== session) return;
			failure = 'failed';
			phase = 'failed';
		} finally {
			clearTimeout(timer);
			audio = null;
			wav = null;
		}
	}

	function again() {
		result = null;
		phase = 'idle';
	}

	function nextPrompt() {
		index = (index + 1) % prompts.length;
		again();
	}

	const cta = $derived<Cta>(
		phase === 'scoring'
			? { label: m.lesson_speak_hold(), disabled: true, onclick: () => {} }
			: {
					label: phase === 'live' ? m.lesson_speak_release() : m.lesson_speak_hold(),
					hold: { onpress: press, onrelease: release },
					onclick: () => {}
				}
	);

	$effect(() => () => {
		session += 1;
		cancelAnimationFrame(raf);
		mic?.close();
		mic = undefined;
		micOnAt = null;
	});
</script>

<section class="flex flex-col gap-4">
	<div
		data-part="prompt"
		class="flex flex-col gap-1 rounded-cell border border-ruled-line bg-white p-4"
	>
		<p class="text-label text-pencil">{m.chy58s2_prompt()}</p>
		<p lang="zh" class="text-headline">{prompt.zh}</p>
		<p>{prompt.kind === 'retell' ? m.chy58s2_retell() : prompt.vi}</p>
	</div>

	{#if phase === 'result' && result}
		<div
			data-part="result"
			class="flex flex-col gap-4 rounded-cell border border-ruled-line bg-white p-4"
		>
			<div class="flex flex-col gap-1">
				<p class="text-label text-pencil">{m.chy58s2_heard()}</p>
				<p data-part="transcript" lang="zh" class="text-title">{result.transcript}</p>
			</div>
			<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
				<span data-part="speech-score" class="font-display text-title"
					>{m.chy58s2_pron({ n: result.pronunciation })}</span
				>
				<span data-part="speech-score" class="font-display text-title"
					>{m.chy58s2_fluency({ n: result.fluency })}</span
				>
				<span data-part="label" class="text-label text-pencil">{m.chy58s1_label()}</span>
			</div>
			<ul class="flex flex-col">
				{#each criteria as [key, name] (key)}
					<li data-part="criterion" class="flex flex-col gap-1 border-t border-ruled-line py-3">
						<span class="flex items-baseline justify-between gap-3">
							<span data-part="name" class="font-semibold">{name()}</span>
							<span class="text-label text-graphite tabular-nums"
								>{m.chy58s2_score({ n: result.rubric[key].score })}</span
							>
						</span>
						<p class="text-graphite">{result.rubric[key].feedback_vi}</p>
					</li>
				{/each}
			</ul>
			{#if result.points.length}
				<div class="flex flex-col gap-2">
					<p class="text-label text-pencil">{m.chy58s2_points()}</p>
					<ul class="flex flex-col gap-2">
						{#each result.points as point, i (i)}
							<li
								data-part="point"
								data-hit={String(point.hit)}
								class={[
									'relative rounded-action px-3 py-2 pr-9',
									point.hit
										? 'border border-ruled-line bg-white/40'
										: 'border-[1.5px] border-dashed border-pencil bg-shaded-paper'
								]}
							>
								<span lang="zh">{point.text}</span>
								{#if point.hit}
									<span
										class="absolute top-1/2 right-2 grid size-[18px] -translate-y-1/2 place-items-center rounded-full bg-lantern-red text-white"
										data-check
										><svg class="size-3 fill-current" aria-hidden="true"
											><use href="#i-bold-check" /></svg
										></span
									>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<p data-part="feedback" class="border-t border-ruled-line pt-3">{result.feedback_vi}</p>
		</div>
		<Button onclick={nextPrompt}>{m.chy58s2_next()}</Button>
		<button
			type="button"
			class="inline-flex min-h-11 items-center self-center rounded-pill border border-ruled-line bg-white/50 px-4 text-[15px] font-medium"
			onclick={again}>{m.chy58s2_again()}</button
		>
	{:else}
		<div
			class="min-h-24 rounded-action border border-dashed border-ruled-line p-4"
			aria-live="polite"
			data-rec
		>
			{#if phase === 'opening'}
				<p class="text-center text-label text-graphite">{m.lesson_speak_opening()}</p>
			{:else if phase === 'live'}
				<div class="flex h-16 items-end justify-center gap-[3px]">
					{#each levels as l, i (i)}
						<i class="w-1 rounded-pill bg-lantern-red" data-bar style="height:{3 + l * 58}px"></i>
					{/each}
				</div>
				<p class="mt-2 text-center text-label text-graphite">
					<span data-timer>{clock(elapsed)}</span> · {m.lesson_speak_listening()}
				</p>
			{:else if phase === 'scoring'}
				<p class="text-center text-label text-graphite">{m.chy57s2_scoring()}</p>
			{:else if phase === 'failed'}
				<p role="alert" class="text-center text-label text-graphite">
					{failure === 'limit'
						? m.chy58s1_limit()
						: failure === 'unheard'
							? m.chy57s2_unheard()
							: m.chy57s2_failed()}
				</p>
			{:else if phase === 'short'}
				<p class="text-center text-label text-graphite">{m.lesson_speak_short()}</p>
			{:else if phase === 'blocked'}
				<p class="text-center text-label text-graphite">{m.chy58s2_blocked()}</p>
			{:else}
				<p class="text-center text-label text-graphite">{m.lesson_speak_idle()}</p>
			{/if}
		</div>
		<HoldButton {cta} />
	{/if}
</section>
