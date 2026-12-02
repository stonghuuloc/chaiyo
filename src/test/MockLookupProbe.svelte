<script lang="ts">
	import type { Ledger } from '#lib/ledger/index.js';
	import TapText from '#lib/lookup/TapText.svelte';
	import MockLookup from '#lib/mock/MockLookup.svelte';

	let { enabled, ledger }: { enabled: boolean; ledger: Ledger | null } = $props();
</script>

<MockLookup {enabled} {ledger}><TapText sentenceId="m-test:你好" hanzi="你好" /></MockLookup>
