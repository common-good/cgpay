<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '$lib/components/Icon.svelte'
  import PassGate from '$lib/components/PassGate.svelte'
  import { deviceSets } from '$lib/device'
  let { data, form } = $props()
  let locked = $state(true) // until the browser's lock (This device) is known to be off, or the password is in
  onMount(() => locked = deviceSets().lockAccount)
</script>

<svelte:head><title>Change account</title></svelte:head>

<main class="container page" data-testid="accounts">
  <h1>Change account</h1>
  {#if locked}
    <PassGate why="Type your password to change account on this device." onunlock={() => locked = false} />
  {:else if data.search}
    <form method="POST" class="search">
      <label for="who">Account</label>
      <input id="who" name="who" data-testid="input-who" value={form?.who ?? ''} placeholder="Name, phone, email or account ID" autocapitalize="off" required />
      {#if form?.err}<p class="err" role="alert" data-testid="accounts-error">{form.err}</p>{/if}
      <button class="btn btn-primary" data-testid="btn-change" type="submit">Change account</button>
    </form>
  {:else}
    <ul class="list-rows card">
      {#each data.accounts as a}
        <li>
          {#if a.qid === data.current}
            <span class="row-link current" data-testid="acct-{a.qid}" aria-current="true"><span class="row-title">{a.name}</span><span class="row-end"><Icon name="check" size={18} /></span></span>
          {:else}
            <a class="row-link" href={a.href} data-testid="acct-{a.qid}"><span class="row-title">{a.name}</span><span class="row-end"><Icon name="chevron" size={18} /></span></a>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  .page { max-width: 560px; margin: 0 auto; padding: var(--sp-4) var(--gutter); display: grid; gap: var(--sp-4); align-content: start; }
  .row-title { flex: 1; }
  .current { cursor: default; color: var(--cg-green); }
  .search { display: flex; flex-direction: column; gap: var(--sp-2); }
  .search input { font: inherit; padding: 12px; border: 1px solid var(--cg-border); border-radius: var(--r-sm); }
  .err { color: #b3261e; margin: 0; }
</style>
