<script lang="ts">
  import type { Snippet } from 'svelte'
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { ms, focusIn, swipeDown, lockScroll } from '$lib/motion'

  // A dialog that rises from the bottom on phones and sits in the middle on wider screens; Escape, the backdrop and a swipe down close it.
  let { title, titleId, onclose, children }: { title: string, titleId?: string, onclose: () => void, children: Snippet } = $props() // titleId: the title's data-testid
  const id = `sheet-${Math.random().toString(36).slice(2, 8)}`
  $effect(() => lockScroll(true))
</script>

<svelte:window onkeydown={e => { if (e.key === 'Escape') onclose() }} />

<button class="sheet-backdrop" type="button" onclick={onclose} aria-label="Close dialog" transition:fade={{ duration: ms(200) }}></button>
<div class="sheet" role="dialog" aria-labelledby={id} aria-modal="true" tabindex="-1"
  use:focusIn use:swipeDown={onclose} transition:fly={{ y: 64, duration: ms(280), easing: cubicOut }}>
  <div class="grip" aria-hidden="true"></div>
  <h3 {id} data-testid={titleId}>{title}</h3>
  {@render children()}
</div>

<style>
  .sheet-backdrop { position: fixed; inset: 0; z-index: 100; border: 0; padding: 0; background: rgba(16, 24, 20, 0.45); cursor: pointer; }
  .sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 101;
    max-height: 85dvh; overflow-y: auto; overscroll-behavior: contain;
    padding: var(--sp-2) var(--sp-4) calc(var(--sp-4) + env(safe-area-inset-bottom));
    background: var(--cg-surface); border-radius: var(--r-lg) var(--r-lg) 0 0; box-shadow: var(--shadow-2);
    display: grid; gap: var(--sp-3);
  }
  .sheet:focus { outline: none; }
  .grip { width: 40px; height: 5px; border-radius: 3px; background: var(--cg-border-strong); justify-self: center; margin-bottom: var(--sp-2); }
  .sheet h3 { font-size: var(--fs-lg); }
  @media (min-width: 640px) {
    .sheet { inset: 0; margin: auto; width: min(460px, calc(100% - 2 * var(--gutter))); height: fit-content; max-height: 80vh; border-radius: var(--r-md); padding: var(--sp-5); }
    .grip { display: none; }
  }
</style>
