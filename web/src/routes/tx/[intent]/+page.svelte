<script lang="ts">
  import PayForm from './PayForm.svelte'

  let { data } = $props()
</script>

{#key data.intent}<PayForm intent={data.intent} isell={data.isell} nonmemberOk={data.nonmemberOk} earliest={data.earliest} cats={data.cats} />{/key}
