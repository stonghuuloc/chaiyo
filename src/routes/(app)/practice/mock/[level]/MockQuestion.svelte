<script lang="ts">
	import { choiceCta, grade } from '#lib/lesson/choice.js';
	import type { Step } from '#lib/lesson/steps/Choice.svelte';
	import type { Cta, Mode } from '#lib/lesson/types.js';
	import { mockSentenceId } from '#lib/content/derive/mock-text.js';
	import TapText from '#lib/lookup/TapText.svelte';
	import { letter, picUrl, type RunItem } from '#lib/mock/run.js';
	import { m } from '#lib/paraglide/messages.js';

	type Props = {
		entry: RunItem;
		mockId: string;
		ask: string;
		mode: Mode;
		last: boolean;
		playsLeft: number | null;
		failed?: boolean;
		onplay: () => void;
		canAnswer?: () => boolean;
		cta: (c: Cta) => void;
		next: (pick: string) => void;
	};
	let {
		entry,
		mockId,
		ask,
		mode,
		last,
		playsLeft,
		failed = false,
		onplay,
		canAnswer = () => true,
		cta,
		next
	}: Props = $props();

	const step = $derived<Step>({
		kind: 'choice',
		id: entry.clip ?? `${entry.section}-${entry.partIndex}-${entry.index}`,
		ask,
		title: entry.part.ask,
		options: entry.opts,
		answer: entry.item.ans,
		missHint: ''
	});

	let pick = $state<string | null>(null);
	let phase = $state<'picking' | 'graded'>('picking');
	const graded = $derived(phase === 'graded' && pick !== null ? grade(step, pick) : null);
	const L = (o: string) => letter(entry.opts, o);

	$effect(() => {
		const c = choiceCta({
			mode,
			last,
			phase,
			picked: pick !== null,
			correct: graded?.correct ?? false,
			missHint: step.missHint
		});
		cta({
			...c,
			hint: mode === 'test' && pick === null ? m.lesson_pick_hint() : c.hint,
			onclick: () => {
				if (pick === null || !canAnswer()) return;
				if (mode === 'feedback' && phase === 'picking') phase = 'graded';
				else next(pick);
			}
		});
	});

	const choose = (option: string) => {
		if (phase === 'graded' || !canAnswer()) return;
		pick = option;
	};
</script>

<p data-part="ask" class="text-label text-pencil">{ask}</p>
<h2 class="mt-1 font-display text-headline">{entry.part.ask}</h2>

{#if entry.item.say}
	<div data-part="listen" class="mt-5 flex items-center gap-4 rounded-cell bg-shaded-paper p-4">
		<button
			type="button"
			class="grid size-14 flex-none place-items-center rounded-full bg-ink text-notebook-paper active:scale-[.96] disabled:opacity-35"
			aria-label={m.chy56s2_play()}
			disabled={playsLeft === 0}
			onclick={onplay}
		>
			<svg class="size-7 fill-current" aria-hidden="true"><use href="#i-fill-speaker-high" /></svg>
		</button>
		<small data-part="plays" class="text-label text-pencil"
			>{playsLeft === null
				? m.chy56s2_plays_free()
				: m.chy56s2_plays_left({ left: playsLeft })}</small
		>
	</div>
	{#if failed}
		<p data-part="play-failed" role="status" class="mt-2 text-label text-graphite">
			{m.chy56s2_play_failed()}
		</p>
	{/if}
{:else}
	<div class="mt-5 border-y border-ruled-line py-5 text-center">
		<p data-part="prompt" lang="zh" class="font-hanzi text-[34px] leading-[1.3]">
			<TapText
				sentenceId={mockSentenceId(mockId, entry.item.text ?? '')}
				hanzi={entry.item.text ?? ''}
			/>
		</p>
		{#if entry.item.q}
			<p
				data-part="q"
				lang="zh"
				class="mt-2 inline-flex items-center gap-1.5 font-hanzi text-[22px]"
			>
				<svg class="size-5 fill-current" aria-hidden="true"><use href="#i-fill-star" /></svg>
				<TapText
					sentenceId={mockSentenceId(mockId, entry.item.q ?? '')}
					hanzi={entry.item.q ?? ''}
				/>
			</p>
		{/if}
	</div>
{/if}

<div
	data-part="opts"
	data-kind={entry.pic ? 'pic' : 'text'}
	class="mt-5 grid gap-2 {entry.pic ? 'grid-cols-3' : 'grid-cols-1'}"
>
	{#each entry.opts as option (option)}
		{@const mark = graded?.marks[option]}
		<button
			type="button"
			class="relative rounded-cell border {entry.pic
				? 'block p-1.5'
				: 'flex min-h-14 items-center px-4 py-3 text-left'} {mark === 'right'
				? 'border-2 border-ink bg-white'
				: mark === 'wrong'
					? 'border-2 border-lantern-red bg-white'
					: pick === option
						? 'border-2 border-ink bg-white'
						: 'border-ruled-line bg-white/40'}"
			aria-pressed={pick === option}
			aria-label={entry.pic ? m.chy56s2_pic({ letter: L(option) }) : undefined}
			data-mark={mark}
			aria-disabled={phase === 'graded' || undefined}
			onclick={() => choose(option)}
		>
			{#if entry.pic}
				<img
					src={picUrl(entry.mockId, option)}
					alt={m.chy56s2_pic({ letter: L(option) })}
					class="block aspect-[3/2] w-full rounded-[10px] bg-shaded-paper object-cover"
				/>
				<span
					data-part="letter"
					class="absolute top-2.5 left-2.5 grid size-6 place-items-center rounded-full bg-white text-[13px] font-bold"
					>{L(option)}</span
				>
			{:else}
				<span data-part="letter" class="mr-3 font-bold text-pencil">{L(option)}</span>
				{#if phase === 'graded'}
					<span lang="zh" class="font-hanzi text-[20px]"
						><TapText sentenceId={mockSentenceId(mockId, option)} hanzi={option} /></span
					>
				{:else}
					<span lang="zh" class="font-hanzi text-[20px]">{option}</span>
				{/if}
			{/if}
			{#if mark}
				<svg
					class="absolute flex-none fill-current {entry.pic
						? 'top-2.5 right-2.5 size-6 rounded-full bg-white p-1'
						: 'top-1/2 right-4 size-5 -translate-y-1/2'}"
					aria-hidden="true"><use href={mark === 'right' ? '#i-bold-check' : '#i-regular-x'} /></svg
				>
			{/if}
		</button>
	{/each}
</div>

<p data-part="verdict" class="mt-4 min-h-6" aria-live="polite">
	{#if graded}
		<b>{graded.verdict} </b>
		{#if entry.pic}
			<span>{m.chy56s3_explain_pic({ letter: L(entry.item.ans) })} </span>
			<TapText sentenceId={mockSentenceId(mockId, entry.item.why)} hanzi={entry.item.why} />
		{:else}
			<span>{m.chy56s3_explain_text({ letter: L(entry.item.ans) })} </span>
			<TapText
				sentenceId={mockSentenceId(mockId, entry.item.ans)}
				hanzi={entry.item.ans}
			/><span>. </span>
			<TapText sentenceId={mockSentenceId(mockId, entry.item.why)} hanzi={entry.item.why} />
		{/if}
	{/if}
</p>
