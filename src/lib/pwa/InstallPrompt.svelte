<script lang="ts">
	import { onMount } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import {
		install,
		isIosTab,
		isStandalone,
		markDismissed,
		offerFor,
		readDismissed
	} from '#lib/pwa/install.js';
	import { updateToast } from '#lib/pwa/update-toast.svelte.js';
	import Toast from '#lib/ui/Toast.svelte';
	import { page } from '$app/state';

	let mounted = $state(false);
	let closed = $state(false);
	let standalone = $state(false);
	let iosTab = $state(false);
	let dismissedAt: number | null = $state(null);
	let hasPrompt = $state(false);

	onMount(() => {
		const nav: Navigator & { standalone?: boolean } = navigator;
		standalone = isStandalone(nav, (q) => matchMedia(q));
		iosTab = isIosTab(nav);
		dismissedAt = readDismissed(localStorage);
		hasPrompt = install.has();
		mounted = true;
		return install.subscribe(() => (hasPrompt = install.has()));
	});

	const offer = $derived(
		mounted && !closed
			? offerFor({
					now: Date.now(),
					dismissedAt,
					standalone,
					iosTab,
					hasPrompt,
					routeId: page.route.id,
					template: page.data.shell?.template
				})
			: null
	);

	async function act() {
		if (offer === 'ios') {
			markDismissed(localStorage, Date.now());
			return;
		}
		const outcome = await install.prompt().catch(() => null);
		if (outcome === 'dismissed') markDismissed(localStorage, Date.now());
	}
</script>

<Toast
	open={offer !== null && !updateToast.open}
	placement="top"
	duration={10000}
	icon="regular-download-simple"
	message={offer === 'ios' ? m.chy61s1_ios() : m.chy61s1_install()}
	actionLabel={offer === 'ios' ? m.chy61s1_ios_ok() : m.chy61s1_install_cta()}
	onaction={act}
	onclose={() => (closed = true)}
/>
