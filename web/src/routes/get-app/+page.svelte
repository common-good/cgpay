<script lang="ts">
  import type { PageData } from './$types'

  let { data }: { data: PageData } = $props()
  const { stores, phone, open } = $derived(data)
</script>

<svelte:head><title>Get CGPay</title></svelte:head>

<main class="container get-app">
  <div class="hero">
    <h1>Get CGPay</h1>
    <p>Pay and get paid with Common Good: an economy owned by the people who use it. The app is free.</p>
  </div>

  <section class="actions">
    {#if open}
      <a class="btn btn-primary" href={open} data-testid="lnk-open">Open CGPay</a>
      <p class="hint">Opens the app if you have it, otherwise the Play Store.</p>
    {/if}
    {#if phone !== 'ios'}
      <a class="btn" class:btn-primary={!open} href={stores.android} data-testid="lnk-android">Get it on Google Play</a>
    {/if}
    {#if phone !== 'android'}
      {#if stores.ios}
        <a class="btn" class:btn-primary={phone === 'ios'} href={stores.ios} data-testid="lnk-ios">Download on the App Store</a>
      {:else}
        <p class="hint" data-testid="ios-soon">CGPay for iPhone is coming soon.</p>
      {/if}
    {/if}
  </section>

  <p class="links">
    <a class="link" href="/welcome" data-testid="lnk-join">Join on the web</a>
    <span aria-hidden="true">-</span>
    <a class="link" href="/login" data-testid="lnk-signin">Sign in</a>
  </p>
</main>

<style>
  .get-app { display: grid; justify-items: center; gap: var(--sp-6); padding-top: var(--sp-6); text-align: center; }
  .hero { display: grid; justify-items: center; gap: var(--sp-3); max-width: 36rem; }
  .hero h1 { font-size: var(--fs-2xl); font-weight: 700; }
  .hero p { color: var(--cg-text-muted); font-size: var(--fs-md); }
  .actions { display: grid; gap: var(--sp-3); width: 100%; max-width: 22rem; }
  .actions .btn { justify-content: center; }
  .hint { color: var(--cg-text-muted); font-size: var(--fs-sm); }
  .links { display: flex; gap: var(--sp-3); color: var(--cg-text-muted); }

  @media (max-width: 639px) {
    .get-app { padding-top: var(--sp-5); gap: var(--sp-5); }
    .hero h1 { font-size: var(--fs-xl); }
  }
</style>
