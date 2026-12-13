<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from 'reka-ui'
import { onMounted, ref } from 'vue'
import { defaultLocation } from '../shared/model'
import ProjectLinks from './ProjectLinks.vue'
import HelpLinks from './HelpLinks.vue'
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
        默认保存位置<small>{{ defaultLocation }} / 课程名称</small>
        <small>如果另选了保存位置，可在「下载任务」中点击「显示所在文件夹」定位文件。</small>
      </div>
    </div>
    <div class="line">
      <div>
        同名文件<small>自动添加序号，保留已有文件。选择“仅下载未下载项”可跳过已下载及待核对项。</small>
      </div>
    </div>
    <div class="line">
      <div>
        雨课堂工具助手 {{ version }}
        <small>支持跨课程批量导出 PDF 课件、归档和恢复课程。任务记录保存在本地。</small>
      </div>
    </div>
    <HelpLinks />
    <ProjectLinks rows />
    <p class="muted">
      本插件并非由雨课堂官方开发，仅供学习使用。<br />
      项目开源，不以营利为目的。
    </p>
  </section>
</template>
<style scoped>
.settings {
  display: flex;
  flex-direction: column;
}
.muted {
  margin-top: auto;
  padding-top: 24px;
  text-align: center;
  text-wrap: balance;
}
</style>
