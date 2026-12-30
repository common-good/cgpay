<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import type { Device } from '$lib/app-shell'
  import { identity, idPhoto, unreachable, type Identity } from './lib/api'
  import { mainId, parseQr, type Card } from './lib/qr'
  import { balanceAfter, cachePhoto, cacheProfile, checkAmount, keepLast, enqueue, flush, makeTx, money, offlinePhoto, offlineProfile, refusals, requeue, twin, unqueue, type Tx } from './lib/tx'
  import { shrink } from './lib/photo'
  import AmountPad from './AmountPad.svelte'
  import Ask from '$lib/components/Ask.svelte'
  import Tip from './Tip.svelte'
  import DescPicker, { descChoices } from '$lib/components/DescPicker.svelte'

  // self: a self-serve cash register, where the customer scanned their own card and pays: no profile to check, no summary to undo from.
  // tips: the company offers the customer a tip after each charge (its Tips setting), from a Tip button on the summary.
  let { device, intent, qr, manager = null, self = false, tips = false, onfail, onrescan, ondone }: { device: Device, intent: string, qr: string, manager?: Card | null, self?: boolean, tips?: boolean, onfail: (msg: string) => void, onrescan: () => void, ondone: (msg?: string, offline?: boolean) => void } = $props()
  const paying = intent === 'pay'
  let who = $state<Identity | null>(null)
  let photo = $state('')
  let card: Card
  let cents = $state(0)
  let description = $state('')
  let choices = $state<string[]>([])
  let cash = $state(false), before = ''
  let dialog = $state<{ text: string, yes: () => void, no?: () => void } | null>(null)
  let sent = $state<{ tx: Tx, key: string } | null>(null)
  let tipping = $state(false)
  let timer: ReturnType<typeof setTimeout>
  const TIMEOUT_S = +(import.meta.env.VITE_TX_TIMEOUT_S || 10)

  const tipOk = $derived(tips && !paying && !self && !!sent && !sent.tx.cash && !sent.tx.tip)

  // With nobody doing anything, the summary finishes itself, so a payment is not undone by accident (later while a tip may still come: the customer needs the time).
  const arm = () => { clearTimeout(timer); timer = setTimeout(done, TIMEOUT_S * (tipOk ? 6 : 1) * 1000) }

  const alert = (text: string) => dialog = { text, yes: () => dialog = null }
  onDestroy(() => clearTimeout(timer))
  const word = paying || self ? 'Pay' : 'Charge'

  async function submit(e: Event) {
    e.preventDefault()
    const a = cents / 100, err = checkAmount(a, paying ? Infinity : cash ? (who!.cashLimit ?? who!.limit) : who!.limit) // paying, the payer's own funds are the server's to check
    if (err) return alert(err)
    const tx = { ...await makeTx(device, card, paying, a, description, manager), ...(cash ? { cash } : {}) }
    if (!await twin(tx)) return keep(tx)
    dialog = { text: `You just ${self ? 'paid' : paying ? 'paid' : 'charged'} ${self ? device.name : who!.name || 'this member'} $${money(a)}. ${word} again?`, yes: () => { dialog = null; keep({ ...tx, dupOk: true }) }, no: () => dialog = null }
  }

  async function keep(tx: Tx) {
    try { sent = { tx, key: await enqueue(tx) } } catch { return alert('This phone is out of space, so the transaction could not be saved. Free some space on the phone and try again.') }
    if (self) done(); else arm()
  }

  const askUndo = () => {
    clearTimeout(timer)
    dialog = {
      text: 'Reverse the transaction?',
      yes: async () => { await unqueue(sent!.key); ondone('The transaction has been reversed.') },
      no: () => { dialog = null; arm() }
    }
  }

  /** The Back button: on the tip screen it returns to the summary, on the summary it means undo, before that it returns to the scanner. */
  export function back() { if (tipping) { tipping = false; arm() } else if (sent) askUndo(); else onrescan() }

  const openTip = () => { clearTimeout(timer); tipping = true }

  // The customer's tip: checked against what they may spend (charge and tip together), confirmed with the total, then kept with the queued charge.
  function pickTip(t: number) {
    if (!(t >= 0)) return alert('Type a percent, such as 18.')
    if (!t) { tipping = false; return arm() }
    const a = +sent!.tx.amount, err = checkAmount(a + t, who!.limit)
    if (err) return alert(err)
    dialog = {
      text: `Total charge including tip is $${money(a + t)}. Okay?`,
      yes: async () => {
        const tx = { ...sent!.tx, tip: t.toFixed(2) }
        try { await requeue(sent!.key, tx) } catch { return alert('This phone is out of space, so the tip could not be saved. Free some space on the phone and try again.') }
        sent = { ...sent!, tx }; dialog = null; tipping = false; arm()
      },
      no: () => dialog = null
    }
  }

  // Sending waits for Done, so that Undo can still take the transaction back before the server has it.
  // A refusal is told right away, while the other member is still there (the server keeps it, so the phone then forgets it).
  async function done() {
    clearTimeout(timer); let off = false
    try { off = await flush() } finally {
      const r = (await refusals()).find(([k]) => k === sent?.key)
      if (r) dialog = { text: `Common Good could not complete this transaction. ${r[1]}`, yes: async () => { await unqueue(r[0]); ondone('', off) } }
      else {
        await keepLast(sent!.key, $state.snapshot(sent!.tx), who?.name || 'Unidentified Member')
        const bal = balanceAfter(sent!.key) // for a customer with only a card
        ondone(self ? `You paid ${device.name} $${money(+sent!.tx.amount)}.${bal === undefined ? '' : ` Your new balance is $${money(bal)}.`}`
          : paying || bal === undefined ? '' : `${who?.name || 'The customer'}'s balance is now $${money(bal)}.`, off)
      }
    }
  }

  // The other account's profile. Anything wrong with the scanned code sends the member back to the dashboard with the reason.
  onMount(async () => {
    try {
      card = parseQr(qr, device.real)
      if (!paying && !card.code) throw new Error('That QR is for payments only.')
      if (card.main === mainId(device.accountId)) throw new Error('That QR is for the same account as yours.')
      try {
        const found = await identity(device, card)
        await cacheProfile(card, found)
        who = found
      } catch (er) {
        if (!unreachable(er)) throw er
        who = await offlineProfile(card)
        if (!paying) photo = await offlinePhoto(card)
        if (!photo && !self) alert('OFFLINE. Trust this member or ask for ID.') // with a photo, the cashier can check the face
        return
      }
      if (!paying && who.limit <= 0) throw new Error('This account has no remaining funds, so a transaction is not possible at this time.')
      choices = descChoices(paying, who.selling, who.isell)
      description = choices[0] ?? ''
      if (!paying) {
        const b = await idPhoto(device, card)
        if (b.size) {
          photo = URL.createObjectURL(b)
          shrink(b).then(jpeg => cachePhoto(card, jpeg), () => {}) // a photo that cannot be made smaller is only not kept
        }
      }
    } catch (er) {
      const m = (er as Error).message
      onfail(m === '404' ? 'That is not a valid Common Good member QR Code.' : isNaN(+m) ? m : "An unexpected error occurred. Please alert Common Good's support team.")
    }
  })
</script>

{#if tipping && sent}
  <Tip amount={+sent.tx.amount} off={!!dialog} onpick={pickTip} />
{:else if sent}
  <h1 data-testid="tx-summary">Transaction Summary</h1>
  <section class="card stack pad">
    <p><span data-testid="action">{paying ? 'Paid' : 'Charged'}</span> to:</p>
    {#if who?.agent}<p data-testid="agent">{who.agent}</p>{/if}
    <h2 data-testid="other-name">{who?.name || 'Unidentified Member'}</h2>
    <p>Description: <span data-testid="description">{sent.tx.description}</span></p>
    <p>Amount: <b>$<span data-testid="amount">{money(Math.abs(+sent.tx.amount))}</span></b></p>
    {#if sent.tx.tip}
      <p>Tip: $<span data-testid="tip-added">{money(sent.tx.tip)}</span></p>
      <p>Total: <b>$<span data-testid="tip-total">{money(+sent.tx.amount + +sent.tx.tip)}</span></b></p>
    {/if}
    <p class="muted" data-testid="thank-you">Thank you for using CGPay for democracy and the common good!</p>
    <div class="btns">
      <button class="btn btn-secondary" data-testid="btn-undo" onclick={askUndo}>Undo</button>
      {#if tipOk}<button class="btn btn-secondary" data-testid="btn-tip" onclick={openTip}>Tip</button>{/if}
    </div>
    <button class="btn btn-primary" data-testid="btn-done" onclick={done}>Done</button>
  </section>
{:else if who}
  <h1 data-testid="action">{self ? `Pay ${device.name}` : word}</h1>
  {#if !self}<section class="who" data-testid="charge-profile">
    {#if photo}<img data-testid="theirPhoto" src={photo} alt="Customer Profile" />{/if}
    {#if who.agent}
      <h2 data-testid="theirAgent">{who.agent}</h2>
      <p data-testid="theirCompany">{who.name}</p>
    {:else}
      <h2 data-testid="theirName">{who.name}</h2>
    {/if}
    <p class="muted" data-testid="theirLocation">{who.location}</p>
  </section>{/if}
  <form class="card stack pad" onsubmit={submit}>
    <AmountPad bind:cents off={!!dialog} />
    <div class="field">
      <label for="description">Description</label>
      <DescPicker {choices} bind:value={description}>
        {#if !self}<label class="check"><input type="checkbox" data-testid="cash" bind:checked={cash} onchange={() => [before, description] = cash ? [description, 'cash'] : ['', before]} /> {paying ? 'Pay the customer for cash they give you' : 'Charge the customer for cash you give them'}</label>{/if}
      </DescPicker>
    </div>
    <button class="btn btn-primary" data-testid="btn-submit" type="submit">{word}</button>
  </form>
{/if}

{#if dialog}<Ask text={dialog.text} onyes={dialog.yes} onno={dialog.no} ids={['messageText', 'btn1', 'btn2']} />{/if}

<style>
  h1, .who, section.card { text-align: center; }
  h2 { font-size: var(--fs-lg); }
  .who { display: grid; justify-items: center; gap: var(--sp-1); }
  img { width: 120px; border-radius: var(--r-sm); }
</style>
