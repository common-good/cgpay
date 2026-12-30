<script lang="ts">
  import type { Snippet } from 'svelte'
  import SiteHeader, { type NavLink } from '$lib/components/SiteHeader.svelte'
  import type { Item } from '$lib/components/AcctMenu.svelte'

  // The website's header and page around each of the app's screens. Without a name the header shows only the brand: a menu would let someone leave a transaction halfway.
  // gate: called instead of opening the account menu (a locked cash register asks for a manager first). wide: the content brings its own page (the dashboard).
  type Props = {
    screen?: string, name?: string, links?: NavLink[], items?: Item[], photo?: string | null, gate?: () => void, open?: boolean, acctOpen?: boolean,
    demo?: boolean, banner?: Snippet, wide?: boolean, onback?: () => void, onclickcapture?: (e: MouseEvent) => void, children: Snippet
  }
  let { screen = 'home', name = '', links = [], items = [], photo = null, gate, open = $bindable(false), acctOpen = $bindable(false), demo = false, banner, wide = false, onback, onclickcapture, children }: Props = $props()
</script>

<div class="frame" data-screen={screen} {onclickcapture} role="presentation">
  {#if demo}<div class="demo-banner" data-testid="demo-mark">DEMO: no money here is real</div>{/if}
  {@render banner?.()}
  <SiteHeader {name} {links} {items} {photo} {gate} bind:open bind:acctOpen />
  {#if wide}{@render children()}
  {:else}
    <main class="page-narrow">
      {#if onback}<button type="button" class="link-button" data-testid="btn-back" onclick={onback}>Back</button>{/if}
      {@render children()}
    </main>
  {/if}
</div>

<style>
  .frame { min-height: 100dvh; display: flex; flex-direction: column; }
  .frame::before { content: ''; height: env(safe-area-inset-top); background: var(--cg-navy); } /* under the phone's status bar */
  .link-button { justify-self: start; }
</style>
