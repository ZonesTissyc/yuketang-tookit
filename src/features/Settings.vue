<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { onMounted, ref } from 'vue'
import { downloadRoot } from '../shared/model'
const enhance = ref(true)
onMounted(async () => {
  enhance.value = (await chrome.storage.local.get('enhance')).enhance !== false
})
function change(v: boolean) {
  enhance.value = v
  void chrome.storage.local.set({ enhance: v })
}
const version = chrome.runtime.getManifest().version
</script>
<template>
  <section class="settings scroll">
    <div class="line">
      <div>网页增强<small>在雨课堂页面显示管理和下载按钮</small></div>
      <SwitchRoot
        class="switch push"
        :model-value="enhance"
        aria-label="网页增强"
        @update:model-value="change"
        ><SwitchThumb
      /></SwitchRoot>
    </div>
    <div class="line">
      <div>
        保存位置<small>浏览器默认下载目录 / {{ downloadRoot }} / 课程名称</small>
      </div>
    </div>
    <div class="line">
      <div>
        同名文件<small>自动添加序号，保留已有文件。选择“仅下载未下载项”可跳过已下载及待核对项。</small>
      </div>
    </div>
    <div class="line">
      <div>雨课堂工具助手 {{ version }}<small>非官方扩展 · 任务记录保存在本地</small></div>
    </div>
  </section>
</template>
