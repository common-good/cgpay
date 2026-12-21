<script lang="ts" module>
  /** The descriptions to offer: paying, the other account's list ("selling"); charging, the member's own ("isell"). */
  export const descChoices = (paying: boolean, theirs?: string[] | null, mine?: string[] | null) => ((paying ? theirs : mine) ?? []).filter(Boolean)
</script>

<script lang="ts">
  import type { Snippet } from 'svelte'

  // The description of a payment or charge, typed or picked from the choices: the store app's scan screen and the web's Pay and Charge form.
  // children: what goes between the box and the choices (the app's "cash" box).
  let { choices, value = $bindable(''), id = 'description', children }: { choices: string[], value?: string, id?: string, children?: Snippet } = $props()
</script>

<input {id} data-testid="input-description" type="text" placeholder="e.g. lunch, rent, supplies, loan, etc." bind:value required />
{@render children?.()}
{#if choices.length > 1}
  <div class="choices" data-testid="desc-choices">
    {#each choices as d, i}<button type="button" class:on={d === value} data-testid="desc-{i + 1}" onclick={() => value = d}>{d}</button>{/each}
  </div>
{/if}

<style>
  .choices { display: flex; flex-wrap: wrap; gap: 8px; }
  .choices button { padding: 8px 12px; font: inherit; background: none; border: 1px solid #1e7a3a; border-radius: 8px; color: #1e7a3a; cursor: pointer; }
  .choices button.on { background: #1e7a3a; color: #fff; }
</style>
