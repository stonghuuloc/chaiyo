<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { LookupHit } from '#lib/catalog/index.js';
	import type { Ledger } from '#lib/ledger/index.js';
	import { setLookup } from '#lib/lookup/context.js';
	import LookupSheet from '#lib/lookup/LookupSheet.svelte';

	let {
		enabled,
		ledger,
		children
	}: { enabled: boolean; ledger: Ledger | null; children: Snippet } = $props();

	let hit = $state<LookupHit | null>(null);
	let anchor = $state<DOMRect>();

	if (untrack(() => enabled))
		setLookup({
			open: (h, rect) => {
				if (!ledger) return;
				hit = h;
				anchor = rect;
			},
			hit: () => hit
		});
</script>

{@render children()}
{#if anchor && ledger}
	<LookupSheet {hit} {ledger} {anchor} onclose={() => (hit = null)} />
{/if}
