<script lang="ts">
  import Icon from '$lib/components/Icon.svelte'
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep, stepHref } from '$lib/steps'

  let { data } = $props()

  let roundup = $state(data.values.roundup)
  let snap = $state(data.values.snap)
  let paper = $state<boolean | null>(data.chosen ? data.values.paper : null) // null: not chosen yet (no default)
  let donate = $state<boolean | null>(data.values.paper ? data.donates : null) // with printed statements: donate their cost, or get them at no charge
  let secret = $state(data.values.secret)
  let nosearch = $state(data.values.nosearch)
  let debt = $state(data.values.debt)
  let balFirst = $state(data.values.balFirst)
  let advanced = $state(false)
  let error = $state<string | null>(null)
  let saving = $state(false)
  let dlg = $state<'food' | 'consent' | null>(null)
  const modal = (d: HTMLDialogElement) => d.showModal() // a dialog shown while it is in the page (Escape closes it: onclose)

  // Electronic statements only with consent to the IRS terms: choosing them (by click or keyboard) opens the dialog instead.
  function electronic(e: Event) {
    if (paper === false) return
    e.preventDefault()
    dlg = 'consent'
  }

  async function submit(e: Event) {
    e.preventDefault()
    error = null
    if (paper === null) { error = 'Choose how you want to receive statements.'; return }
    if (paper && donate === null) { error = 'Choose one of the three options for printed statements.'; return }
    saving = true
    const body: Record<string, boolean> = { paper, secret, balFirst }
    if (paper) body.donate = !!donate
    if (!data.co) Object.assign(body, { roundup, snap, nosearch })
    if (!data.underage && (data.debtOk || debt)) body.debt = debt
    const r = await saveStep('preferences', body)
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.preferences} - Common Good</title></svelte:head>

<StepShell title={STEP_TITLES.preferences} step="preferences" progress={data.progress} {error} {saving} onsubmit={submit}>
  {#if !data.co}
    <div class="field">
      <label><input type="checkbox" data-testid="roundup" bind:checked={roundup} /> Round Up!</label>
      <span>Round all your payments up to a whole dollar amount and donate the cents toward building the Common Good Economy in your area.</span>
    </div>

    <div class="field with-info">
      <label><input type="checkbox" data-testid="snap" bind:checked={snap} /> Need Food Assistance?</label>
      <button type="button" class="info" aria-label="About food assistance" data-testid="btn-snap-info" onclick={() => dlg = 'food'}><Icon name="info" /></button>
    </div>
  {/if}

  <fieldset class="field">
    <legend>Statements:</legend>
    <label><input type="radio" name="statements" data-testid="statements-electronic" checked={paper === false} onclick={electronic} /> I will accept electronic statements.</label>
    <label><input type="radio" name="statements" data-testid="statements-paper" checked={paper === true} onchange={() => (paper = true)} /> I choose to receive printed statements by mail.</label>
    {#if paper}
      <div class="ways" role="radiogroup" aria-label="Printed statements" data-testid="paper-ways">
        <label><input type="radio" name="paperWay" data-testid="paper-not" onclick={electronic} /> I agree to accept electronic statements.</label>
        <label><input type="radio" name="paperWay" data-testid="paper-donate" checked={donate === true} onchange={() => (donate = true)} /> I will donate ${data.cost} per month to cover the postage and handling costs for this service and agree to have this amount be drawn from my bank account.</label>
        {#if donate && data.needBank}<p class="muted" data-testid="need-bank">You have not connected a bank account. Until you <a href={stepHref('fund')} target="_blank" rel="noopener">connect one</a>, the donation can come only from your Common Good balance.</p>{/if}
        <label><input type="radio" name="paperWay" data-testid="paper-free" checked={donate === false} onchange={() => (donate = false)} /> I choose to receive printed statements by mail, despite the financial and labor cost that must then be covered by donations from my friends and neighbors.</label>
      </div>
    {/if}
  </fieldset>

  <button type="button" class="btn btn-link" data-testid="btn-advanced" onclick={() => (advanced = !advanced)}>{advanced ? 'Hide' : 'Show'} advanced options</button>

  {#if advanced}
    <div class="field">
      <label><input type="checkbox" data-testid="secret" bind:checked={secret} /> Secret Balance</label>
      <span>Don't let merchants see my balance, even if I ask.</span>
    </div>

    {#if !data.co}
      <div class="field">
        <label><input type="checkbox" data-testid="nosearch" bind:checked={nosearch} /> No Search</label>
        <span>Let members identify my account only by phone, email, or account ID - not by name.</span>
      </div>
    {/if}

    {#if !data.underage}
      <div class="field">
        <label><input type="checkbox" data-testid="debt" bind:checked={debt} disabled={!data.debtOk} /> Debt Okay</label>
        <span>Use your Common Good card as a <i>credit</i> card, allowing your account balance to go negative, limited by your credit limit (currently ${data.limit.toFixed(2)}), based on your average monthly account activity. When you use your credit line (that is, when your balance goes negative) it is a short-term loan from your Common Good community. <b>In choosing this option, you agree to bring your balance back up above zero within 30 days.</b></span>
        {#if !data.debtOk}
          <span><b>NOTE:</b> This setting is disabled unless you <a href={stepHref('fund')}>choose automatic refills from a bank account</a>, with a target balance.</span>
        {/if}
      </div>
    {/if}

    <div class="field">
      <label><input type="checkbox" data-testid="balFirst" bind:checked={balFirst} /> Balance 1st</label>
      <span>When making a payment, use your Common Good balance as much as possible, pulling as little as possible from your bank account.</span>
    </div>
  {/if}

  {#snippet foot()}
    {#if !data.progress && !data.depends}<p class="close"><a class="muted" href="/close-account" data-testid="close-account">Close this account</a></p>{/if}
  {/snippet}
</StepShell>

{#if dlg === 'food'}<dialog class="dlg" use:modal onclose={() => dlg = null} aria-labelledby="food-h" data-testid="food-dialog">
  <h3 id="food-h">Need Food Assistance?</h3>
  <p>If you struggle to afford healthy food, consider answering "Yes" here. This is a request for financial assistance from other Common Good members in your community. Your answer is private - only program administrators can tell who is receiving this assistance. Typically answer "Yes" if you are eligible for any of the following (whether or not you have actually applied): {data.snapList}. (Food assistance may not yet be available in your area.)</p>
  <button type="button" class="btn btn-secondary btn-block" data-testid="btn-food-close" onclick={() => dlg = null}>Close</button>
</dialog>{/if}

{#if dlg === 'consent'}<dialog class="dlg" use:modal onclose={() => dlg = null} aria-labelledby="irs-h" data-testid="consent-dialog">
  <h3 id="irs-h">Disclaimers required by the IRS</h3>
  <div class="dlg-body" data-testid="irs-disclaimer">
    <p>Your choice of how to receive statements applies to monthly account statements and annual 1099-K statements (which you are not required to file with your tax return) you receive from now on. You can change your preference at any time by returning to this Preferences page (on the Settings menu) or by notifying the Regional Administrator by mail: {data.regName}, {data.regAddr}. Any change will be confirmed in writing (electronically if you accept electronic statements, otherwise by US Mail). You may also ask the Regional Administrator for a paper copy without changing your preference for electronic statements in the future.</p>
    <p>To view your electronic statements, you need a typical computer or mobile device connected to the internet, including an email program and a web browser. To print the statements, you need a printer.</p>
    <p>Your annual tax statements will be accessible online from January through December.</p>
  </div>
  <p class="q">Do you consent to electronic notices on these terms?</p>
  <div class="btns">
    <button type="button" class="btn btn-primary" data-testid="btn-consent" onclick={() => { paper = false; dlg = null }}>I Consent</button>
    <button type="button" class="btn btn-secondary" data-testid="btn-consent-cancel" onclick={() => dlg = null}>Cancel</button>
  </div>
</dialog>{/if}

<style>
  .close { margin: var(--sp-5) 0 0; text-align: center; font-size: var(--fs-sm); }
  .ways p { margin: 0; }
  .ways { display: grid; gap: var(--sp-2); margin-left: var(--sp-5); }
  .with-info { display: flex; align-items: center; }
  .info { display: inline-grid; place-items: center; width: var(--tap); height: var(--tap); margin: -10px 0; border: 0; padding: 0; background: none; color: var(--cg-info); cursor: pointer; }
  .dlg { width: min(460px, calc(100% - 32px)); max-height: 88vh; border: 0; border-radius: var(--r-md); padding: var(--sp-5); box-shadow: var(--shadow-2); color: var(--cg-text); font-size: var(--fs-sm); line-height: 1.45; }
  .dlg[open] { display: grid; gap: var(--sp-3); }
  .dlg::backdrop { background: rgba(16, 24, 20, 0.45); }
  .dlg h3 { margin: 0; font-size: var(--fs-lg); line-height: 1.3; }
  .dlg p { margin: 0; }
  .dlg-body { display: grid; gap: var(--sp-3); }
  .q { font-weight: 700; font-size: var(--fs-base); }
</style>
