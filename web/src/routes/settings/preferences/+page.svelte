<script lang="ts">
  import { phpUrl } from '$lib/utils'

  let { data } = $props()

  let roundup = $state(data.values.roundup)
  let snap = $state(data.values.snap)
  let paper = $state(data.values.paper)
  let secret = $state(data.values.secret)
  let nosearch = $state(data.values.nosearch)
  let debt = $state(data.values.debt)
  let balFirst = $state(data.values.balFirst)
  let advanced = $state(false)
  let error = $state<string | null>(null)
  let saving = $state(false)

  async function submit(e: Event) {
    e.preventDefault()
    error = null
    saving = true
    const body: Record<string, boolean> = { paper, secret, balFirst }
    if (!data.co) Object.assign(body, { roundup, snap, nosearch })
    if (!data.underage && (data.debtOk || debt)) body.debt = debt
    try {
      const res = await fetch('/api/preferences', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok) {
        error = (await res.json().catch(() => ({})))?.message ?? `Could not save (${res.status}). Try again.`
        return
      }
      window.location.href = phpUrl((await res.json()).next)
    } catch {
      error = 'Network error - please try again.'
    } finally {
      saving = false
    }
  }
</script>

<svelte:head><title>Account Preferences - Common Good</title></svelte:head>

<main class="auth">
  <div class="auth-card" role="region" aria-labelledby="prefs-h1">
    <div class="auth-head">
      <h1 id="prefs-h1">Account Preferences</h1>
    </div>

    <form class="stack" onsubmit={submit} novalidate>
      {#if !data.co}
        <div class="field">
          <label><input type="checkbox" data-testid="roundup" bind:checked={roundup} /> Round Up!</label>
          <span>Round all your payments up to a whole dollar amount and donate the cents toward building the Common Good Economy in your area.</span>
        </div>

        <div class="field">
          <label><input type="checkbox" data-testid="snap" bind:checked={snap} /> Food Assistance?</label>
          <span>If you struggle to afford healthy food, consider answering "Yes" here. This is a request for financial assistance from other Common Good members in your community. Your answer is private - only program administrators can tell who is receiving this assistance. Typically answer "Yes" if you are eligible for any of the following (whether or not you have actually applied): {data.snapList}. (Food assistance may not yet be available in your area.)</span>
        </div>
      {/if}

      <fieldset class="field">
        <legend>Statements:</legend>
        <label><input type="radio" name="statements" data-testid="statements-electronic" checked={!paper} onchange={() => (paper = false)} /> I will accept electronic statements**.</label>
        <label><input type="radio" name="statements" data-testid="statements-paper" checked={paper} onchange={() => (paper = true)} /> I choose to receive printed statements by mail. <span>I agree to pay ${data.cost} per month to cover the postage and handling costs for this service.</span></label>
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
              <span><b>NOTE:</b> This setting is disabled unless you <a href={phpUrl('settings/fund')}>choose automatic refills from a bank account</a>, with a target balance.</span>
            {/if}
          </div>
        {/if}

        <div class="field">
          <label><input type="checkbox" data-testid="balFirst" bind:checked={balFirst} /> Balance 1st</label>
          <span>When making a payment, use your Common Good balance as much as possible, pulling as little as possible from your bank account.</span>
        </div>
      {/if}

      {#if error}
        <p class="alert alert-error" role="alert">{error}</p>
      {/if}

      <button type="submit" class="btn btn-primary btn-block" data-testid="btn-save" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
    </form>

    <div data-testid="irs-disclaimer">
      <h4>** Disclaimers required by the IRS:</h4>
      <p>Your choice of how to receive statements applies to all statements you receive from now on. You can change your preference at any time by returning to this Preferences page (on the Settings menu) or by notifying the Regional Administrator by mail: {data.regName}, {data.regAddr}. Any change will be confirmed in writing (electronically if you accept electronic statements, otherwise by US Mail). You may also ask the Regional Administrator for a paper copy without changing your preference for electronic statements in the future.</p>
      <p>To view your electronic statements, you need a typical computer or mobile device connected to the internet, including an email program and a web browser. To print the statements, you need a printer.</p>
      <p>Your annual tax statements will be accessible online from January through December.</p>
    </div>
  </div>
</main>
