<script setup lang="ts">
/**
 * Data sempre em DD/MM/AAAA. O `<input type="date">` segue o idioma do navegador: em um Chrome em
 * inglês ele pede mês antes do dia, e a troca passaria despercebida.
 */
const model = defineModel<string>({ required: true })

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  const digits = input.value.replace(/\D/g, '').slice(0, 8)
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean)
  const text = parts.join('/')
  model.value = text
  // Quando o texto formatado não muda, o Vue não atualiza o campo sozinho.
  input.value = text
}
</script>

<template>
  <input
    :value="model"
    type="text"
    inputmode="numeric"
    placeholder="DD/MM/AAAA"
    autocomplete="off"
    class="field num"
    @input="onInput"
  />
</template>
