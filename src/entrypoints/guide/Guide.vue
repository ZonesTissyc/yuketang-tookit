<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowUpRight } from 'lucide-vue-next'
import { changelog, repository } from '../../shared/releases'
import { defaultLocation } from '../../shared/model'
const version = chrome.runtime.getManifest().version
const updates = ref(location.hash === '#updates')
window.addEventListener('hashchange', () => {
  updates.value = location.hash === '#updates'
  window.scrollTo(0, 0)
})
watch(
  updates,
  (value) => {
    document.title = (value ? '更新日志' : '使用指南') + ' · 雨课堂工具助手'
  },
  { immediate: true },
)
</script>
<template>
  <header>
    <nav>
      <img src="/icons/icon-32.png" width="26" height="26" alt="" />
      <strong>雨课堂工具助手</strong>
      <a href="#guide" :aria-current="!updates ? 'page' : undefined">使用指南</a>
      <a href="#updates" :aria-current="updates ? 'page' : undefined">更新日志</a>
    </nav>
  </header>
  <main v-if="updates" class="history">
    <h1>更新日志</h1>
    <p>当前安装版本 v{{ version }}</p>
    <p>
      商店安装的扩展由浏览器更新。手动安装时，请先核对发布版本，下载对应浏览器的压缩包。解压至原扩展目录，再到扩展管理页点击「重新加载」并刷新雨课堂。
    </p>
    <section v-for="item in changelog" :key="item.version">
      <h2>v{{ item.version }}</h2>
      <ul>
        <li v-for="change in item.changes" :key="change">{{ change }}</li>
      </ul>
    </section>
    <a :href="repository + '/releases'" target="_blank" rel="noopener noreferrer"
      >在 GitHub 查看所有发布版本 <ArrowUpRight
    /></a>
  </main>
  <main v-else>
    <div class="intro">
      <div>
        <h1>从「我听的课」开始</h1>
        <p>登录长江雨课堂，刷新首页。搜索框右侧会出现三个入口，点击「雨课堂工具助手」打开侧栏。</p>
      </div>
      <a
        class="start"
        href="https://changjiang.yuketang.cn/v2/web/index"
        target="_blank"
        rel="noopener noreferrer"
        >打开长江雨课堂 <ArrowUpRight
      /></a>
    </div>
    <img
      class="home"
      src="/guide/home.png"
      alt="搜索课程右侧依次为雨课堂工具助手、批量导出课件和课程归档"
    />
    <p class="location"><strong>默认保存位置</strong>　{{ defaultLocation }} / 课程名称</p>
    <div class="columns">
      <div>
        <section>
          <h2>保存当前课件</h2>
          <p>进入课堂报告，在课件预览区点击「保存 PDF」。同一堂课有多份课件时，勾选需要的文件再下载。</p>
          <figure><img src="/guide/save.png" alt="打印课件左侧的保存 PDF 按钮" /></figure>
        </section>
        <section>
          <h2>归档和恢复课程</h2>
          <p>
            勾选旧课，点击「归档」并核对课程名。确认后课程会从首页移除。要恢复课程，请在「已归档」中点击「恢复」并确认。
          </p>
          <figure><img src="/guide/archive.png" alt="归档前核对课程名称的确认窗口" /></figure>
        </section>
      </div>
      <section>
        <h2>跨课程批量下载</h2>
        <p>在首页点击「批量导出课件」，勾选课程后点击「选择课件」。核对底部已选总数，再点击「下载」。</p>
        <figure>
          <img class="batch" src="/guide/batch.png" alt="两门课程共勾选四份课件，底部显示下载四份 PDF" />
        </figure>
      </section>
    </div>
    <section>
      <h2>在哪里找到下载的 PDF？</h2>
      <p>
        下载时可以收起侧栏，请保留已登录的雨课堂页面。点击首页「雨课堂工具助手」查看全部进行中的下载，点击课程页「导出课件」查看本课下载。进入「全部任务」可查看结果、重试失败项，或点击「显示所在文件夹」找到实际文件。
      </p>
      <figure><img src="/guide/result.png" alt="已下载的任务提供打开、定位文件和重新下载操作" /></figure>
    </section>
    <footer>图中课程为示例数据。仅保存你有权下载的课件。</footer>
  </main>
</template>
<style>
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  font:
    14px/1.75 'Segoe UI',
    'Microsoft YaHei UI',
    sans-serif;
  color: #182847;
}
header {
  border-bottom: 1px solid #dee6f4;
}
nav,
main {
  width: min(960px, 92%);
  margin: auto;
}
nav,
.intro,
a {
  display: flex;
  align-items: center;
}
nav {
  gap: 12px;
  height: 62px;
}
nav strong {
  margin-right: auto;
}
a {
  color: #235ad2;
  text-decoration: none;
  gap: 6px;
  min-height: 36px;
  width: fit-content;
}
a:hover {
  text-decoration: underline;
}
a:focus-visible {
  outline: 2px solid #2865ed;
  outline-offset: 3px;
}
a svg {
  width: 16px;
}
nav a {
  color: #526580;
  height: 100%;
  border-bottom: 3px solid transparent;
  padding: 3px 4px 0;
}
nav [aria-current] {
  color: #235ad2;
  border-color: #2865ed;
}
.intro {
  gap: 16px;
  justify-content: space-between;
  flex-wrap: wrap;
  padding: 24px 0 16px;
}
.home {
  background: #f1f4ff;
  padding: 4px;
  border-radius: 6px;
}
h1,
h2,
p,
figure {
  margin: 0;
}
h1 {
  font-size: 24px;
}
h2 {
  font-size: 18px;
}
p,
footer {
  color: #526580;
  margin-top: 6px;
}
.start {
  background: #2865ed;
  color: white;
  padding: 4px 14px;
  border-radius: 6px;
}
.start:hover {
  background: #164fcf;
  text-decoration: none;
}
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 44px;
}
section {
  margin: 24px 0;
}
figure {
  margin-top: 14px;
  padding: 12px;
  background: #f3f6ff;
  border-radius: 6px;
}
img {
  display: block;
  max-width: 100%;
}
.batch {
  width: 268px;
  margin: auto;
}
footer {
  font-size: 12px;
  padding-bottom: 32px;
}
.history {
  max-width: 720px;
  padding-top: 36px;
}
.history section {
  border-top: 1px solid #dee6f4;
  padding-top: 20px;
}
@media (max-width: 740px) {
  .columns {
    display: block;
  }
  nav {
    gap: 6px;
    font-size: 13px;
  }
  .intro {
    padding-top: 20px;
  }
  .batch {
    width: 100%;
    max-width: 439px;
  }
}
</style>
