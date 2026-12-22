<script lang="ts">
  import { enhance } from '$app/forms'

  // Asks for the member's password before a locked choice (This device's locks); onunlock runs once it is right.
  let { why, onunlock }: { why: string, onunlock: () => void } = $props()
  let err = $state(''), busy = $state(false)
</script>

<form method="POST" action="/device?/unlock" class="stack" data-testid="pass-gate" use:enhance={() => {
  busy = true; err = ''
  return async ({ result }) => {
    busy = false
    if (result.type === 'success') onunlock()
    else err = result.type === 'failure' ? String(result.data?.err ?? 'That did not work.') : 'That did not work. Try again.'
  }
}}>
  <div class="field">
    <label for="gate-pass">{why}</label>
    <input id="gate-pass" name="pass" type="password" data-testid="input-pass" autocomplete="current-password" required />
    {#if err}<p class="field-err" role="alert" data-testid="pass-error">{err}</p>{/if}
  </div>
  <button class="btn btn-primary" data-testid="btn-unlock" type="submit" disabled={busy}>Continue</button>
</form>
