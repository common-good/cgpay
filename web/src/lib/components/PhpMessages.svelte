<script lang="ts">
  import Icon from '$lib/components/Icon.svelte'
  // Messages PHP left for the member (say() before a redirect here), shown as text above the page until dismissed.
  type PhpMessage = { type: string, text: string }
  let { messages }: { messages: PhpMessage[] } = $props()
  let shown = $state<PhpMessage[]>([])
  $effect(() => { shown = messages }) // a new layout load brings PHP's next messages
  const cls = (type: string) => type === 'error' ? 'alert-error' : type === 'warning' ? 'alert-warn' : 'alert-ok'
</script>

{#if shown.length}
  <div class="php-msgs">
    {#each shown as m, i}
      <div class="alert {cls(m.type)}" role={m.type === 'error' ? 'alert' : 'status'} data-testid="php-msg-{m.type}">
        <Icon name={m.type === 'status' ? 'check' : 'alert'} size={20} />
        <p data-testid="php-msg-text">{m.text}</p>
        <button type="button" aria-label="Dismiss" data-testid="php-msg-close" onclick={() => shown = shown.filter((_, j) => j !== i)}><Icon name="x" size={18} /></button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .php-msgs { display: grid; gap: var(--sp-2); width: 100%; max-width: var(--page-max); margin: var(--sp-4) auto 0; padding: 0 var(--gutter); }
  p { flex: 1; margin: 0; white-space: pre-line; }
  button { border: 0; background: none; color: inherit; cursor: pointer; display: grid; place-items: center; width: var(--tap); height: var(--tap); margin: -12px -12px -12px 0; }
</style>
