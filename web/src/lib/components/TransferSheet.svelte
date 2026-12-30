<script lang="ts">
  import { untrack } from 'svelte'
  import Icon from './Icon.svelte'
  import Sheet from './Sheet.svelte'
  import { fmtMoney } from '$lib/money'
  import { transferErr, type BankInfo } from '$lib/info'

  // The Transfer sheet: ask for a transfer from or to the account's bank, and see (and cancel) the transfers on the way. Web app and store app.
  // onsend: send the request (amount positive from the bank, negative to it; cat: the category, where the account chooses one); returns '' when it is in, else why not, shown in the sheet.
  // oncancel: cancel the waiting transfers one way; absent when that cannot be done now (offline). asOf: when the balance was last known, if not now.
  type Props = {
    bank: BankInfo, balance: number, connectHref: string, offline?: boolean, asOf?: string,
    onsend: (amount: number, cat?: number) => Promise<string>, oncancel?: (way: 'in' | 'out') => Promise<void>, onclose: () => void
  }
  let { bank, balance, connectHref, offline = false, asOf = '', onsend, oncancel, onclose }: Props = $props()

  let into = $state(untrack(() => bank.sponsored)) // to the bank
  let amt = $state(''), err = $state(''), busy = $state(false), cat = $state('')
  const cats = $derived(bank.cats ?? [])
  const amount = $derived(Math.round(Number(amt.replace(/[$,\s]/g, '')) * 100) / 100 || 0)
  const going = $derived([
    ['in', bank.pendingIn, 'from your bank'], ['out', bank.pendingOut, 'to your bank'], ['other', bank.pendingOther, 'on its way in (not cancelable)']
  ].filter(([, n]) => +n > 0) as ['in' | 'out' | 'other', number, string][])

  async function send(e: SubmitEvent) {
    e.preventDefault()
    if (busy) return
    const signed = into ? -amount : amount
    if ((err = transferErr(bank, signed) || (cats.length && !cat ? 'Choose a category.' : ''))) return
    busy = true
    try { err = await onsend(signed, cat ? Number(cat) : undefined) } finally { busy = false }
    if (!err) onclose()
  }

  async function cancel(way: 'in' | 'out') {
    if (busy || !oncancel) return
    busy = true
    try { await oncancel(way) } finally { busy = false }
  }
</script>

<Sheet title="Transfer funds" onclose={() => { if (!busy) onclose() }}>
  {#if !bank.hasBank}
    <p data-testid="no-bank">You have no bank account connected.</p>
    <a class="btn btn-primary btn-block" href={connectHref || '#'} aria-disabled={!connectHref || offline || undefined} data-testid="btn-connect-bank">Connect a bank account</a>
    {#if offline}<p class="note">Connecting a bank account needs a connection.</p>{/if}
    <button type="button" class="btn btn-secondary btn-block" onclick={onclose}>Close</button>
  {:else}
    <form class="form" onsubmit={send} novalidate>
      {#if offline}
        <div class="alert alert-warn"><Icon name="wifiOff" size={20} /><p>You are offline. The request goes out when you are back online.</p></div>
      {/if}
      <p class="note" data-testid="transfer-avail">Balance {fmtMoney(balance)}{asOf ? ` (as of ${asOf})` : ''}. You can transfer up to {fmtMoney(bank.maxOut)} to your bank today.</p>
      <fieldset class="field">
        <legend>Direction</legend>
        <div class="segmented">
          {#if !bank.sponsored}<label data-testid="dir-from"><input type="radio" name="dir" value={false} bind:group={into}> From my bank</label>{/if}
          <label data-testid="dir-to"><input type="radio" name="dir" value={true} bind:group={into}> To my bank</label>
        </div>
      </fieldset>
      {#if cats.length}
        <div class="field">
          <label for="transfer-cat">Category</label>
          <select id="transfer-cat" data-testid="transfer-cat" bind:value={cat} onchange={() => err = ''}>
            <option value="">--- What budget category? ---</option>
            {#each cats as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
          </select>
        </div>
      {/if}
      <div class="field">
        <label for="transfer-amount">Amount</label>
        <input id="transfer-amount" data-testid="amount" inputmode="decimal" autocomplete="off" bind:value={amt} oninput={() => err = ''}>
        {#if err}<p class="field-err" role="alert" data-testid="transfer-err">{err}</p>{/if}
      </div>
      <p class="note">It may take up to 4 business days to arrive (3 if you ask before 2pm Eastern).
        {#if !going.length}You have no transfers in process.{/if}</p>
      {#if going.length}
        <ul class="going" data-testid="transfers-going">
          {#each going as [way, n, what]}
            <li><span>{fmtMoney(n)} {what}</span>
              {#if way !== 'other' && oncancel}<button type="button" class="btn btn-secondary" data-testid="btn-cancel-{way}" disabled={busy} onclick={() => cancel(way)}>Cancel</button>{/if}
            </li>
          {/each}
        </ul>
        {#if !oncancel}<p class="note">Canceling a transfer needs a connection.</p>{/if}
      {/if}
      <button class="btn btn-primary btn-block" data-testid="btn-transfer-go" disabled={busy}>Transfer {fmtMoney(amount)}</button>
      <button type="button" class="btn btn-secondary btn-block" disabled={busy} onclick={onclose}>Cancel</button>
    </form>
  {/if}
</Sheet>

<style>
  .form { display: grid; gap: var(--sp-3); }
  .note { font-size: var(--fs-sm); color: var(--cg-text-muted); }
  .going { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); font-size: var(--fs-sm); }
  .going li { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-3); }
  .going .btn { min-height: 36px; padding: 0 var(--sp-3); }
</style>
