<script lang="ts">
  import StepShell from '$lib/components/StepShell.svelte'
  import { STEP_TITLES, goNext, saveStep } from '$lib/steps'
  import { MAX_ID_B64, cleanSsn, dobErr, ssnErr } from '$lib/verifyid-validation'

  let { data } = $props()
  const v = $state({ method: 'ssn' as 'ssn' | 'id', legalName: data.legalName, federalId: '', dob: '', idType: '' })
  let file = $state<string | null>(null)
  let error = $state<string | null>(null)
  let saving = $state(false)
  const SIDE = 1600 // the longer side of an ID photo, shrunk to fit the server's limit

  // Read the chosen ID: a photo is shrunk to a JPEG; a PDF goes as it is, if it is small enough
  function choose(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0]
    ;[error, file] = [null, null]
    if (!f) return
    if (f.type === 'application/pdf') {
      if (f.size * 4 / 3 > MAX_ID_B64) { error = 'That PDF is too big. Take a photo of your ID instead, or email it to us.'; return }
      const r = new FileReader()
      r.onload = () => (file = r.result as string)
      r.readAsDataURL(f)
      return
    }
    if (!f.type.startsWith('image/')) { error = 'That file is not a photo or a PDF.'; return }
    const i = new Image(), url = URL.createObjectURL(f)
    i.onload = () => {
      const k = Math.min(1, SIDE / Math.max(i.naturalWidth, i.naturalHeight))
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) })
      c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height)
      let q = 0.85, s = c.toDataURL('image/jpeg', q)
      while (s.length > MAX_ID_B64 && q > 0.35) s = c.toDataURL('image/jpeg', q -= 0.1)
      if (s.length > MAX_ID_B64) error = 'That photo is too big. Try another, or email it to us.'
      else file = s
      URL.revokeObjectURL(url)
    }
    i.onerror = () => { error = 'That photo could not be read. Try another file.'; URL.revokeObjectURL(url) }
    i.src = url
  }

  async function submit(e: Event) {
    e.preventDefault()
    error = v.method === 'ssn' ? ssnErr(v.federalId) : file ? null : 'Choose a photo of your ID.'
    error ??= dobErr(v.dob)
    if (error) return
    saving = true
    const r = await saveStep('verifyid', v.method === 'ssn' ? { ...v, federalId: cleanSsn(v.federalId), idType: '' } : { ...v, federalId: '', file })
    if ('next' in r) goNext(r.next)
    else [error, saving] = [r.error, false]
  }
</script>

<svelte:head><title>{STEP_TITLES.verifyid} - Common Good</title></svelte:head>

<StepShell title="Identity verification" step="verifyid" progress={data.progress} {error} {saving} label="Submit" onsubmit={submit}>
  <p>As a registered Money Services Business, we are required by law to verify your identity. Your information is encrypted.</p>

  <div class="field">
    <label for="legalName">Your legal name</label>
    <input id="legalName" data-testid="legalName" autocomplete="name" bind:value={v.legalName} />
    <small class="muted">If your legal name is different (or longer), correct it here.</small>
  </div>

  <fieldset class="field">
    <legend>How would you like to verify?</legend>
    <label><input type="radio" name="method" data-testid="method-ssn" checked={v.method === 'ssn'} onchange={() => (v.method = 'ssn')} /> Type your social security number and birth date</label>
    <label><input type="radio" name="method" data-testid="method-id" checked={v.method === 'id'} onchange={() => (v.method = 'id')} /> Upload a photo of your driver's license or other government photo ID (checked by our staff)</label>
  </fieldset>

  {#if v.method === 'ssn'}
    <div class="field">
      <label for="federalId">Social security number</label>
      <input id="federalId" data-testid="federalId" type="password" inputmode="numeric" autocomplete="off" bind:value={v.federalId} />
    </div>
  {:else}
    <div class="field">
      <label for="idType">Type of ID</label>
      <input id="idType" data-testid="idType" bind:value={v.idType} placeholder="Driver's license" />
    </div>
    <label class="btn btn-secondary choose">
      {file ? 'Choose another file' : 'Choose a photo of your ID'}
      <input type="file" accept="image/*,application/pdf" data-testid="id-file" onchange={choose} />
    </label>
    {#if file}<p class="muted" data-testid="id-chosen">Your ID is ready to send.</p>{/if}
  {/if}

  <div class="field">
    <label for="dob">Birth date</label>
    <input id="dob" data-testid="dob" type="date" autocomplete="off" bind:value={v.dob} />
  </div>
</StepShell>

<style>
  .choose { position: relative; align-self: flex-start; }
  .choose input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  fieldset label { display: block; }
</style>
