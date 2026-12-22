<script lang="ts">
  import { onMount } from 'svelte'
  import { addTyped, choose, current, dftAcct, member, type Account, type Member } from './lib/accounts'
  import { typeAccount } from './lib/auth'
  import AcctList from '$lib/components/AcctList.svelte'

  // Change account: a list of the member's accounts, as on the website (works offline), and for admins a box to type any account (needs a connection).
  let { ondone }: { ondone: () => void } = $props()

  let m = $state<Member>(), uid = $state(0), dft = $state(false), who = $state(''), error = $state(''), busy = $state(false)
  onMount(async () => {
    m = await member()
    uid = (await current())?.uid ?? 0
    dft = (await dftAcct()) === uid
  })

  const MESSAGES: Record<string, string> = { 'not-found': 'There is no such account.', 'not-allowed': 'You cannot act for that account.', 'bad-token': 'Sign in again.' }

  const use = async (a: Account) => { await choose($state.snapshot(a), dft); ondone() } // a plain copy: the store cannot keep a reactive proxy

  async function type(e: Event) {
    e.preventDefault(); error = ''; busy = true
    try {
      const { data } = await typeAccount(who.trim())
      if (data.account) { await addTyped(data.account as Account, dft); ondone() }
      else error = MESSAGES[data.error] ?? 'That did not work. Try again.'
    } catch { error = 'No connection. Connect to the internet to type an account.' } finally { busy = false }
  }
</script>

<h1>Change account</h1>
{#if m}
  <label class="check"><input type="checkbox" data-testid="dft" bind:checked={dft} /> Use the account I choose when the app opens</label>
  {#if m.admin}
    <form class="stack" onsubmit={type}>
      <div class="field">
        <label for="who">Account</label>
        <input id="who" data-testid="who" bind:value={who} placeholder="Name, phone, email or account ID" autocapitalize="off" required />
        {#if error}<p class="field-err" role="alert">{error}</p>{/if}
      </div>
      <button class="btn btn-primary" data-testid="btn-use" disabled={busy}>Change account</button>
    </form>
    {#if m.accounts.length > 1}<p class="muted">or choose one you used:</p>{/if}
  {/if}
  {#if !m.admin || m.accounts.length > 1}<AcctList accounts={m.accounts.map(a => ({ id: a.name, name: a.name, current: a.uid === uid, onclick: () => use(a) }))} />{/if}
{/if}
