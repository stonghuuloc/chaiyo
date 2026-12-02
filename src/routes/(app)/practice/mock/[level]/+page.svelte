<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Cta } from '#lib/lesson/types.js';
	import type { Ledger } from '#lib/ledger/index.js';
	import { learnerLedger } from '#lib/learner/index.js';
	import { writeMockResult } from '#lib/mock/handoff.js';
	import MockLookup from '#lib/mock/MockLookup.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import {
		answered,
		canPlay,
		clock,
		createRun,
		pick,
		played,
		playsLeft,
		refund,
		start,
		tick
	} from '#lib/mock/run.js';
	import { m } from '#lib/paraglide/messages.js';
	import Button from '#lib/ui/Button.svelte';
	import FocusFrame from '#lib/ui/FocusFrame.svelte';
	import MockQuestion from './MockQuestion.svelte';

	let { data } = $props();

	type Player = {
		play: (key: string, o: { slow: boolean }) => Promise<boolean>;
		pause: () => void;
	};

	let run = $state.raw(untrack(() => createRun(data.mock, data.mode)));
	let current = $state<Cta | null>(null);
	let player: Player | null = null;
	let loading: Promise<Player | null> | null = null;
	let live = false;
	let failed = $state<number | null>(null);
	let saved = $state(false);
	let ledger = $state<Ledger | null>(null);
	let leaving = $state(false);
	let discarding = false;

	const total = $derived(run.items.length);
	const exam = $derived(run.mode === 'exam');
	const section = $derived(run.mock.sections[run.section]);
	const entry = $derived(run.items[run.n]);
	const name = $derived(section.title.toLowerCase());
	const sectionItems = $derived(run.items.filter((e) => e.section === run.section).length);
	const exit = $derived(resolve('/(app)/practice/skill') + '?k=thi&lv=' + data.level);
	const at = $derived(`${run.phase}:${run.n}`);
	const timing = $derived(exam && run.phase === 'item' ? run.section : -1);
	const done = $derived(run.phase === 'done');
	const guard = $derived(run.mode === 'exam' && run.phase !== 'done');
	const low = $derived(exam && run.phase === 'item' && run.left <= 60);
	const count = $derived(
		exam
			? clock(run.phase === 'intro' ? section.minutes * 60 : run.left)
			: run.phase === 'intro'
				? `${run.n}/${total}`
				: run.phase === 'item'
					? `${run.n + 1}/${total}`
					: `${total}/${total}`
	);
	const action = $derived<Cta | null>(
		run.phase === 'intro'
			? {
					label: m.chy56s2_start_section({ name }),
					caret: true,
					onclick: () => (run = start(run, performance.now()))
				}
			: run.phase === 'item'
				? current
				: null
	);

	const loadPlayer = () => {
		if (!loading) {
			loading = import('#lib/audio/index.js')
				.then((a) => {
					if (live) player = a.player;
					return player;
				})
				.catch(() => null)
				.finally(() => (loading = null));
		}
		return loading;
	};

	beforeNavigate(({ type, cancel }) => {
		if (guard && !discarding && type !== 'leave') {
			cancel();
			leaving = true;
		}
	});

	$effect(() => {
		const session = data.mode === 'practice' ? data.session : undefined;
		ledger = null;
		if (!session) return;
		let alive = true;
		learnerLedger(session)
			.then((l) => {
				if (alive) ledger = l;
			})
			.catch(() => {});
		return () => {
			alive = false;
		};
	});

	$effect(() => {
		live = true;
		void loadPlayer();
		return () => {
			live = false;
		};
	});

	$effect(() => {
		void at;
		return () => player?.pause();
	});

	$effect(() => {
		if (timing < 0) return;
		const step = () => (run = tick(run, performance.now()));
		const id = setInterval(step, 1000);
		document.addEventListener('visibilitychange', step);
		return () => {
			clearInterval(id);
			document.removeEventListener('visibilitychange', step);
		};
	});

	const saveResult = () => {
		try {
			writeMockResult(sessionStorage, {
				mockId: run.mock.id,
				level: data.level,
				mode: run.mode,
				contentSha: data.contentSha,
				picks: run.picks
			});
			saved = true;
		} catch {
			saved = false;
		}
	};

	$effect(() => {
		if (done) untrack(saveResult);
	});

	const canAnswer = () => {
		run = tick(run, performance.now());
		return run.phase === 'item';
	};

	const playClip = async () => {
		if (!canAnswer() || !canPlay(run) || !entry.clip) return;
		const n = run.n;
		const clip = entry.clip;
		const activePlayer = player ?? (await loadPlayer());
		if (!live || !canAnswer() || run.n !== n || !canPlay(run)) return;
		if (!activePlayer) return void (failed = n);
		failed = null;
		run = played(run);
		if (await activePlayer.play(clip, { slow: false })) return;
		if (!live) return;
		run = refund(run, n);
		if (run.phase === 'item' && run.n === n) failed = n;
	};
	const onplay = () => void playClip();
</script>

<svelte:head><title>{m.chy56s2_title({ level: data.level })}</title></svelte:head>

<MockLookup enabled={data.mode === 'practice'} {ledger}>
	<FocusFrame step={at}>
		{#snippet top()}
			<div class="grid grid-cols-[44px_1fr_auto] items-center gap-3">
				{#if guard}
					<button
						type="button"
						data-part="exit"
						class="grid size-11 place-items-center rounded-full"
						aria-label={m.chy56s2_exit()}
						onclick={() => (leaving = true)}
					>
						<svg class="size-[22px] fill-current" aria-hidden="true"
							><use href="#i-regular-x" /></svg
						>
					</button>
				{:else}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve()d path plus a query -->
					<a
						href={exit}
						data-part="exit"
						class="grid size-11 place-items-center rounded-full"
						aria-label={m.chy56s2_exit()}
					>
						<svg class="size-[22px] fill-current" aria-hidden="true"
							><use href="#i-regular-x" /></svg
						>
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				{/if}
				<div
					data-seg
					aria-hidden="true"
					class="grid grid-cols-[repeat(var(--n),1fr)] gap-[2px]"
					style="--n:{total}"
				>
					{#each run.items.keys() as i (i)}
						{@const on = done || i < run.n}
						<i class="h-1 rounded-pill {on ? 'bg-lantern-red' : 'bg-ruled-line'}" data-on={on}></i>
					{/each}
				</div>
				<span
					data-part="count"
					data-low={low || undefined}
					aria-label={exam ? m.chy56s2_count_label() : undefined}
					class="min-w-11 text-right text-label tabular-nums {low
						? 'font-semibold text-ink'
						: 'font-semibold text-graphite'}">{count}</span
				>
			</div>
		{/snippet}

		{#if run.phase === 'intro'}
			<div data-part="intro" class="mt-8">
				<h2 class="font-display text-[28px] leading-[1.2] font-semibold">
					{m.chy56s2_intro_title({ name })}
				</h2>
				<p class="mt-2 text-graphite">
					{exam
						? section.plays
							? m.chy56s2_intro_exam_plays({
									items: sectionItems,
									minutes: section.minutes,
									plays: section.plays
								})
							: m.chy56s2_intro_exam({ items: sectionItems, minutes: section.minutes })
						: m.chy56s2_intro_practice({ items: sectionItems })}
				</p>
				{#if exam}
					<p class="mt-2 text-graphite">{m.chy56s2_intro_timer()}</p>
				{/if}
			</div>
		{:else if run.phase === 'item'}
			{#key run.n}
				<MockQuestion
					{entry}
					mockId={data.mock.id}
					ask={m.chy56s2_ask({
						section: section.title,
						part: entry.partIndex + 1,
						n: run.n + 1,
						total
					})}
					mode={exam ? 'test' : 'feedback'}
					last={entry.last}
					playsLeft={playsLeft(run)}
					failed={failed === run.n}
					{onplay}
					{canAnswer}
					cta={(c: Cta) => (current = c)}
					next={(p: string) => {
						current = null;
						run = pick(run, p);
					}}
				/>
			{/key}
		{:else if saved}
			<div data-part="done" class="mt-8">
				<h2 class="font-display text-[28px] leading-[1.2] font-semibold">
					{m.chy56s2_done_title()}
				</h2>
				<p class="mt-2 text-graphite">
					{m.chy56s2_done_body({ n: answered(run), total })}
				</p>
			</div>
		{:else}
			<div data-part="save-failed" role="alert" class="mt-8">
				<h2 class="font-display text-[28px] leading-[1.2] font-semibold">
					{m.chy56s2_save_failed_title()}
				</h2>
				<p class="mt-2 text-graphite">{m.chy56s2_save_failed_body()}</p>
			</div>
		{/if}

		{#snippet actions()}
			{#if done && saved}
				<Button href={exit}>{m.chy56s2_done_back()}</Button>
			{:else if done}
				<Button onclick={saveResult}>{m.chy56s2_save_retry()}</Button>
			{:else}
				<Button
					caret={action?.caret}
					disabled={!action || action.disabled}
					onclick={action?.onclick}
				>
					{action?.label ?? ''}
				</Button>
				<p class="mt-2 min-h-5 text-center text-label text-graphite">{action?.hint ?? ''}</p>
			{/if}
		{/snippet}
	</FocusFrame>

	<Sheet open={leaving && guard} title={m.chy56s3_leave_title()} onclose={() => (leaving = false)}>
		<p data-part="exit-body" class="mt-2 text-graphite">{m.chy56s3_leave_body()}</p>
		<div class="mt-5 grid gap-3">
			<Button onclick={() => (leaving = false)}>{m.chy56s3_leave_keep()}</Button>
			<Button variant="outline" href={exit} onclick={() => (discarding = true)}>
				{m.chy56s3_leave_go()}
			</Button>
		</div>
	</Sheet>
</MockLookup>
