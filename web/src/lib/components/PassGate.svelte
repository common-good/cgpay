<script lang="ts">
  import { enhance } from '$app/forms'

  // Asks for the member's password before a locked choice (This device's locks); onunlock runs once it is right.
  let { why, onunlock }: { why: string, onunlock: () => void } = $props()
  let err = $state(''), busy = $state(false)
</script>

<form method="POST" action="/device?/unlock" class="gate" data-testid="pass-gate" use:enhance={() => {
  busy = true; err = ''
  return async ({ result }) => {
    busy = false
    if (result.type === 'success') onunlock()
    else err = result.type === 'failure' ? String(result.data?.err ?? 'That did not work.') : 'That did not work. Try again.'
  }
}}>
  <label for="gate-pass">{why}</label>
  <input id="gate-pass" name="pass" type="password" data-testid="input-pass" autocomplete="current-password" required />
  {#if err}<p class="err" role="alert" data-testid="pass-error">{err}</p>{/if}
  <button class="btn btn-primary" data-testid="btn-unlock" type="submit" disabled={busy}>Continue</button>
</form>

<style>
  .gate { display: flex; flex-direction: column; gap: var(--sp-2); }
  .gate input { font: inherit; padding: 12px; border: 1px solid var(--cg-border); border-radius: var(--r-sm); }
  .err { color: #b3261e; margin: 0; }
</style>
