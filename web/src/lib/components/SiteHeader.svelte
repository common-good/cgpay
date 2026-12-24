<script module lang="ts">
  export type NavLink = { label: string, href: string, active?: boolean, testid?: string } // href '' shows the item as unavailable
</script>

<script lang="ts">
  import { lockScroll } from '$lib/motion'
  import Brand from './Brand.svelte'
  import Icon from './Icon.svelte'
  import AcctMenu, { type Item } from './AcctMenu.svelte'

  // The header of the web app and the store app: the brand, the menu (a panel behind a button on phones) and the account picture with its menu.
  // Without a name (signed out) it shows only the brand and any links, with no menu. open: the menu panel is open; acctOpen: the account menu is.
  type Props = { name?: string, links?: NavLink[], items?: Item[], photo?: string | null, gate?: () => void, open?: boolean, acctOpen?: boolean }
  let { name = '', links = [], items = [], photo = null, gate, open = $bindable(false), acctOpen = $bindable(false) }: Props = $props()
  $effect(() => { if (open) return lockScroll() })
  $effect(() => { if (acctOpen) open = false }) // one menu at a time (the menu button closes the profile menu itself)
</script>

<svelte:window onkeydown={e => { if (e.key === 'Escape') open = false }} />

<nav class="topnav" class:open data-testid="topnav">
  <Brand size={32} />
  {#if name}
    <div class="menu" id="main-menu">
      <ul class="nav-links">
        {#each links as l}
          {#if l.href}
            <li><a class:active={l.active} href={l.href} data-testid={l.testid ?? 'nav-' + l.label.toLowerCase()} onclick={() => open = false}>{l.label}</a></li>
          {:else}
            <li><button type="button" class="nav-disabled" title="Member site link not configured">{l.label}</button></li>
          {/if}
        {/each}
      </ul>
      <div class="account"><span class="hi" data-testid="hi">Hi, {name}</span></div>
    </div>
    {#if links.length}
      <button type="button" class="menu-btn" data-testid="btn-menu" aria-label="Menu" aria-controls="main-menu" aria-expanded={open} onclick={() => { open = !open; acctOpen = false }}>
        <Icon name={open ? 'x' : 'menu'} size={24} />
      </button>
    {/if}
    <AcctMenu {name} {photo} {items} {gate} bind:open={acctOpen} />
  {:else}
    <div class="spacer"></div>
    {#each links as l}<a class="visitor" href={l.href} data-testid={l.testid}>{l.label}</a>{/each}
  {/if}
</nav>
{#if open}<button type="button" class="menu-backdrop" aria-label="Close menu" onclick={() => open = false}></button>{/if}

<style>
  .topnav {
    view-transition-name: topnav;
    position: relative; z-index: 50;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    column-gap: var(--sp-6);
    padding: 0 var(--gutter);
    min-height: 60px;
    background: var(--cg-navy);
    color: var(--cg-on-navy);
  }
  .menu { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-6); min-width: 0; }
  .nav-links { list-style: none; padding: 0; margin: 0; display: flex; gap: var(--sp-1); min-width: 0; }
  .nav-links a, .nav-disabled {
    display: flex; align-items: center; min-height: var(--tap); padding: 0 var(--sp-3);
    color: var(--cg-on-navy-muted); font-size: var(--fs-sm); font-weight: 500; white-space: nowrap;
    border-radius: var(--r-sm); text-decoration: none; position: relative;
    transition: color var(--dur-fast), background-color var(--dur-fast);
  }
  .nav-links a.active { color: var(--cg-on-navy); }
  .nav-links a.active::after { content: ''; position: absolute; left: var(--sp-3); right: var(--sp-3); bottom: 4px; height: 2px; border-radius: 2px; background: currentColor; }
  @media (hover: hover) { .nav-links a:hover { color: var(--cg-on-navy); background: var(--cg-navy-soft); text-decoration: none; } }
  .visitor { color: var(--cg-on-navy); font-size: var(--fs-sm); }
  .nav-disabled { background: none; border: 0; opacity: 0.55; cursor: not-allowed; }
  .account { display: flex; align-items: center; gap: var(--sp-3); }
  .hi { font-size: var(--fs-sm); }
  .menu-btn, .menu-backdrop { display: none; }

  /* Phones: brand on the left; the menu button and the profile picture on the right. The menu opens under its button,
     looking like the profile picture's menu (AcctMenu): a white card of plain rows with the name on top. */
  @media (max-width: 799px) {
    .topnav { grid-template-columns: 1fr auto auto; column-gap: var(--sp-2); padding-right: var(--sp-3); }
    .menu-btn {
      display: grid; place-items: center; width: var(--tap); height: var(--tap); border: 0; border-radius: var(--r-sm);
      background: none; color: var(--cg-on-navy); cursor: pointer;
    }
    .open .menu-btn { background: var(--cg-navy-soft); }
    .menu {
      display: none; position: absolute; top: 56px; right: calc(var(--sp-3) + 40px + var(--sp-2)); z-index: 10;
      flex-direction: column; align-items: stretch; gap: 0;
      min-width: 200px; max-width: calc(100vw - 2 * var(--sp-3)); max-height: calc(100dvh - 64px); overflow-y: auto;
      padding: 6px 0; background: #fff; color: #1a1f1c; border-radius: 8px; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
    }
    .open .menu { display: flex; }
    .nav-links { flex-direction: column; gap: 0; }
    .nav-links a, .nav-disabled { display: block; width: 100%; min-height: 0; padding: 10px 16px; color: #1a1f1c; font-size: inherit; font-weight: inherit; text-align: left; border-radius: 0; }
    @media (hover: hover) { .nav-links a:hover { color: #1a1f1c; background: #f0f3f0; } }
    .nav-links a.active { color: #1a1f1c; font-weight: 600; }
    .nav-links a.active::after { display: none; }
    .account { order: -1; padding: 8px 16px; border-bottom: 1px solid #e4e8e4; }
    .hi { font-size: 0.85rem; color: #5a615e; }
    .menu-backdrop { display: block; position: fixed; inset: 0; z-index: 40; border: 0; padding: 0; background: none; cursor: default; }
  }
  .spacer { flex: 1; }
</style>
