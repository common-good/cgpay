<script lang="ts">
  import type { ActionData, PageData } from './$types'

  let { data, form }: { data: PageData, form: ActionData } = $props()
  const ERRORS: Record<string, string> = {
    register: 'A cash register works only in the new app. Install it, then open the link from the old app again.',
    'bad-code': 'That link has expired or was used already. Open the old app again for a new one, or sign in.',
    unavailable: 'Something went wrong. Please try again.'
  }
</script>

<svelte:head>
  <title>CGPay has a new app</title>
  {#if data.appStoreId && data.code}<meta name="apple-itunes-app" content="app-id={data.appStoreId}, app-argument={data.self}" />{/if}
</svelte:head>

{#if data.back}
<main class="container moved" data-testid="moved-back">
  <h1>{data.none ? 'No old CGPay app here' : 'Done'}</h1>
  <p>{data.none ? 'There is nothing to move from the old CGPay app on this phone.' : 'The old CGPay app is moved.'} Close this to go back to the new app.</p>
</main>
{:else}
<main class="container moved" data-testid="moved">
  <h1>CGPay has a new app</h1>
  <p>Install it, then open the link from the old CGPay app again: the new app opens signed in, set up as before.</p>
  <p class="stores">
    <a class="btn" href={data.play} data-testid="lnk-play">Get it on Google Play</a>
    {#if data.appStore}<a class="btn" href={data.appStore} data-testid="lnk-app-store">Download on the App Store</a>{/if}
  </p>
  {#if data.code}
    <form method="POST">
      <input type="hidden" name="code" value={data.code} />
      <button class="link" data-testid="btn-web">Or go on to your account in this browser</button>
    </form>
  {/if}
  {#if form?.error}<p class="err" role="alert" data-testid="moved-error">{ERRORS[form.error] ?? ERRORS.unavailable}</p>{/if}
  <p><a class="link" href="/login" data-testid="lnk-signin">Sign in</a></p>
</main>
{/if}

<style>
  .moved { max-width: 32rem; display: flex; flex-direction: column; gap: 16px; }
  .stores { display: flex; flex-wrap: wrap; gap: 12px; }
  .err { color: #b3261e; }
</style>
