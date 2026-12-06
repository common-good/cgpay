<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep, skipStep } from '$lib/steps'
  import { MIN_WEEKLY_BUMP, R_ACHMIN_DEFAULT, R_MIN_DEFAULT, acctErr, cleanAcct, routingErr } from '$lib/fund-validation'

  let { data } = $props()
  const v = $state({
    connect: !data.later, routingNumber: '', bankAccount: '', refills: data.refill, cashout: data.cashout,
    target: String(data.minimum), achMin: String(data.achMin || R_ACHMIN_DEFAULT), saveWeekly: String(data.saveWeekly),
    autopay: data.autopays.filter(p => p.auto).map(p => p.uid)
  })
  let error = $state<string | null>(null)
  let saving = $state(false)
  const connecting = $derived(!data.hasBank && v.connect)
  const title = $derived(data.hasBank ? 'Banking settings' : 'Connect a checking account')

  async function send(op: 'save' | 'clear' | 'remove') {
    error = null
    if (op === 'save' && connecting) error = routingErr(cleanAcct(v.routingNumber)) ?? acctErr(cleanAcct(v.bankAccount))
    if (error) return
    saving = true
    const r = await saveStep('fund', { ...v, op })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }

  async function notNow() {
    saving = true
    const r = await skipStep('fund', true)
    if ('next' in r) window.location.href = r.next
    else [error, saving] = [r.error, false]
  }

  function refills(on: boolean) {
    v.refills = on
    if (on && !+v.target) v.target = String(R_MIN_DEFAULT)
  }
</script>

<svelte:head><title>{STEP_TITLES.fund} - Common Good</title></svelte:head>

{#snippet amount(id: 'target' | 'achMin' | 'saveWeekly', label: string, help: string)}
  <div class="field">
    <label for={id}>{label}</label>
    <input {id} data-testid={id} inputmode="decimal" bind:value={v[id]} />
    <small class="muted">{help}</small>
  </div>
{/snippet}

{#snippet yesNo(name: string, value: boolean, set: (on: boolean) => void)}
  <span class="row">
    <label><input type="radio" {name} data-testid="{name}-no" checked={!value} onchange={() => set(false)} /> No</label>
    <label><input type="radio" {name} data-testid="{name}-yes" checked={value} onchange={() => set(true)} /> Yes</label>
  </span>
{/snippet}

{#if data.depends}
  <main class="auth"><div class="auth-card">
    <h1>{title}</h1>
    <p data-testid="depends"><b>Note:</b> This feature is not permitted for trial and sponsored accounts.</p>
  </div></main>
{:else}
<StepShell {title} progress={data.progress} {error} {saving} label={connecting ? 'Connect' : 'Save'} onsubmit={e => { e.preventDefault(); send('save') }}>
  {#if data.hasBank}
    <p class="row">Account: <span data-testid="bank">xxxxxx{data.last4bank}</span>
      <button type="button" class="btn btn-secondary" data-testid="btn-remove" disabled={saving} onclick={() => send('remove')}>Remove connection</button></p>
  {:else}
    {#if data.oldTarget}
      <p>Target balance: <span data-testid="old-target">{data.oldTarget}</span>
        <button type="button" class="btn btn-secondary" data-testid="btn-clear" disabled={saving} onclick={() => send('clear')}>Clear</button>
        <br /><small class="muted">Your target balance does nothing without a connected bank account.</small></p>
    {/if}
    {#if data.later}
      <fieldset class="field"><legend>Connect a bank account?</legend>{@render yesNo('connect', v.connect, on => (v.connect = on))}</fieldset>
    {:else if !data.minimum}
      <p data-testid="reassurance">You will need a way to get funds in and/or out of your Common Good account, so you will probably want to connect a bank account.</p>
      <p><b>Note:</b> Funds are transferred only at your explicit request or when you approve an invoice, overspend your Common Good balance, or choose automatic refills.
        See our <a href="https://commongood.earth/about-us/privacy-and-security" target="_blank" rel="noopener">Privacy and Security Policy</a> for how your information is protected.</p>
    {/if}
    {#if v.connect}
      <div class="field">
        <label for="routingNumber">Routing number</label>
        <input id="routingNumber" data-testid="routingNumber" inputmode="numeric" autocomplete="off" bind:value={v.routingNumber} />
        <small class="muted">Type carefully your bank's routing number (check to be sure it's correct!).</small>
      </div>
      <div class="field">
        <label for="bankAccount">Account number</label>
        <input id="bankAccount" data-testid="bankAccount" inputmode="numeric" autocomplete="off" bind:value={v.bankAccount} />
        <small class="muted">Type <b>carefully</b> your account number.</small>
      </div>
    {/if}
  {/if}

  {#if data.hasBank || v.connect}
    {#if data.co && !data.sponsored}
      <fieldset class="field">
        <legend>Cashout</legend>
        {#each ['no automatic cashout', 'weekly (automatic)', 'monthly (automatic)'] as label, i (i)}
          <label><input type="radio" name="cashout" data-testid="cashout-{i}" checked={v.cashout === i} onchange={() => (v.cashout = i)} /> {label}</label>
        {/each}
        <small class="muted">If you choose weekly or monthly automatic transfers to your bank account, the system will leave some amount in your Common Good account for your short term expenses.</small>
      </fieldset>
    {/if}
    {#if data.autopays.length}
      <fieldset class="field">
        <legend>Invoices</legend>
        {#each data.autopays as p (p.uid)}
          <label><input type="checkbox" data-testid="autopay-{p.uid}" value={p.uid} bind:group={v.autopay} /> Autopay {p.name}</label>
        {/each}
        <small class="muted">When you choose automatic invoice payment for a particular company, funds will be drawn from your bank account as needed. Leave the box(es) unchecked if you want to request transfers explicitly.</small>
      </fieldset>
    {/if}
    {#if !data.sponsored}
      <fieldset class="field">
        <legend>Refills</legend>
        {@render yesNo('refills', v.refills, refills)}
        <small class="muted">Refill your Common Good account automatically when it goes below a chosen target balance?
          {data.co ? 'Say No if you will be receiving plenty of payments from customers to cover expenses for supplies, vendor services, and payroll.' : 'Say no if you tend to bounce checks.'}</small>
      </fieldset>
      {#if v.refills}
        {@render amount('target', 'Target balance', 'How much to keep in your Common Good account, for purchases. Aim for enough to cover a month of expenses. When your balance goes below this amount, the system automatically refills it for you from your bank account. Refilling may take 1-4 days.'
          + (data.balance < 0 ? ` If you choose a negative amount, it will be increased by $${MIN_WEEKLY_BUMP} a week until it is greater than zero.` : ''))}
        {@render amount('achMin', 'Minimum transfer', 'This much (or more, if necessary) will be transferred from your bank account to your Common Good account when your balance goes below the target balance you chose, above. The suggested amount works well for most people.')}
        {@render amount('saveWeekly', 'Save weekly', 'Putting money away as savings can be a challenge. This may help: choose a small additional amount to be added automatically to your target balance every week.')}
      {/if}
    {/if}
  {/if}

  {#if data.progress && data.progress.n < data.progress.of && !data.hasBank && !data.later}<!-- never the last step left: nothing would finish the task -->
    <button type="button" class="btn btn-ghost btn-block" data-testid="btn-not-now" title="Connect a bank account later, in Settings" disabled={saving} onclick={notNow}>Not now</button>
  {/if}
</StepShell>
{/if}

<style>
  .row { display: flex; flex-wrap: wrap; gap: var(--sp-2); align-items: center; }
  fieldset { border: 0; padding: 0; margin: 0; }
  legend { font-weight: 600; margin-bottom: var(--sp-2); }
</style>
