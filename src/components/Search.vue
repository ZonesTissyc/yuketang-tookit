<script setup lang="ts">
import { Search } from 'lucide-vue-next'
defineProps<{ label: string }>()
const model = defineModel<string>()
</script>
<template>
  <label class="search"
    ><Search /><input type="search" :aria-label="label" :placeholder="label" v-model="model"
  /></label>
</template>
