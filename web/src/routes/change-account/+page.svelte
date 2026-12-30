<script lang="ts">
  import { onMount } from 'svelte'
  import AcctList from '$lib/components/AcctList.svelte'
  import PassGate from '$lib/components/PassGate.svelte'
  import { deviceSets } from '$lib/device'
  let { data, form } = $props()
  let locked = $state(true) // until the browser's lock (This device) is known to be off, or the password is in
  onMount(() => locked = deviceSets().lockAccount)
</script>

<svelte:head><title>Change account</title></svelte:head>

<main class="page-narrow" data-testid="accounts">
  <h1>Change account</h1>
  {#if locked}
    <PassGate why="Type your password to change account on this device." onunlock={() => locked = false} />
  {:else if data.search}
    <form method="POST" class="stack">
      <div class="field">
        <label for="who">Account</label>
        <input id="who" name="who" data-testid="input-who" value={form?.who ?? ''} placeholder="Name, phone, email or account ID" autocapitalize="off" required />
        {#if form?.err}<p class="field-err" role="alert" data-testid="accounts-error">{form.err}</p>{/if}
      </div>
      <button class="btn btn-primary" data-testid="btn-change" type="submit">Change account</button>
    </form>
  {:else}
    <AcctList accounts={data.accounts.map(a => a.qid === data.current ? { id: a.qid, name: a.name, current: true } : { id: a.qid, name: a.name, href: a.href })} />
  {/if}
</main>
