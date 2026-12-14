import { test, expect, chromium } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'

const root = path.resolve(process.env.BUILD_DIR || '.output/chrome-mv3')
const base = 'https://changjiang.yuketang.cn'
const books = [
  {
    name: '2026秋-[主修课程]生物文本挖掘和知识发现概论-0001A(生信2401,生信2402)',
    teacher: { name: '夏静波' },
    term: '2026秋',
    classroom_id: 1,
  },
  {
    name: '2025春-[主修课程]Python程序设计-0002(计算机类2407,计算机类2405)',
    teacher: { name: '史倩倩' },
    term: '2025春',
    classroom_id: 2,
  },
]
const buildings = ['信息学院', '生命科学技术学院', '人工智能学院']
const classes = ['生信2401', '生信2402', '生信2502']
// 头像取自微信 CDN 的绝对地址，少数留空以覆盖首字母降级。
const avatar = (n: number, blank: boolean) =>
  blank ? '' : 'https://thirdwx.qlogo.cn/mock/' + n + '/96'
const roster = (cid: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({
    user_id: cid * 1000 + i,
    name: '学生' + String(i + 1).padStart(2, '0'),
    school_number: '2024' + String(3172102000 + i * 7),
    tradition_class_name: classes[i % classes.length],
    department_name: buildings[i % buildings.length],
    role: 5,
    is_pro: true,
    is_unbind: i % 19 === 0,
    nickname: '',
    avatar_96: avatar(cid * 1000 + i, i % 17 === 0),
  }))
const face = (n: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="hsl(${n % 360},58%,58%)"/><circle cx="48" cy="37" r="17" fill="#fff" opacity=".9"/><ellipse cx="48" cy="90" rx="27" ry="25" fill="#fff" opacity=".9"/></svg>`

test('课程成员：课程页入口、名单、搜索与导出', async ({}, testInfo) => {
  test.setTimeout(120000)
  const target = testInfo.outputPath('files')
  fs.mkdirSync(target, { recursive: true })
  const profile = testInfo.outputPath('profile')
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true })
  fs.writeFileSync(
    path.join(profile, 'Default', 'Preferences'),
    JSON.stringify({ download: { default_directory: target, prompt_for_download: false } }),
  )
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: process.env.YKT_BROWSER || 'chromium',
    headless: true,
    downloadsPath: target,
    acceptDownloads: true,
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
  })
  try {
    const isWorker = (sw: { url: () => string }) => sw.url().endsWith('/background.js')
    const worker =
      ctx.serviceWorkers().find(isWorker) ??
      (await ctx.waitForEvent('serviceworker', { predicate: isWorker }))
    const origin = 'chrome-extension://' + new URL(worker.url()).host
    await ctx.route(
      'https://api.github.com/repos/ZonesTissyc/yuketang-tookit/releases/latest',
      (route) =>
        route.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: { tag_name: 'v1.1.0', draft: false, prerelease: false },
        }),
    )
    await worker.evaluate(() =>
      chrome.storage.local.set({ releasePrompt: '', enhance: true }),
    )
    const page = (body: string) => ({ contentType: 'text/html; charset=utf-8', body })
    const home = `<html lang="zh"><style>body{font:14px "Microsoft Yahei";margin:0;background:#f1f4ff;color:#15254b}.el-tabs__header{background:white;padding:16px 32px;font-weight:bold}main{padding:24px 32px}.index_search_container{display:flex;width:272px;height:32px;background:white;border:1px solid #cddcff;align-items:center;border-radius:6px;margin-bottom:16px}input{border:0;margin-left:10px}.log{padding:24px 32px;background:white}.radioTab{display:flex;gap:12px}</style><body><div class="el-tabs__header"><span class="el-tabs__item is-active">我听的课</span></div><main><div class="index_search_container"><input placeholder="搜索课程"></div><div class="log"><div class="radioTab"><div class="el-radio-group"><label>全部</label><label>已结束</label></div></div></div></main></body></html>`
    await ctx.route('https://thirdwx.qlogo.cn/**', (r) => {
      const n = Number(new URL(r.request().url()).pathname.replace(/\D/g, '')) || 0
      return r.fulfill({ contentType: 'image/svg+xml', body: face(n) })
    })
    await ctx.route('https://*.yuketang.cn/**', async (r) => {
      const u = new URL(r.request().url())
      const p = u.pathname
      const json = (data: unknown) => r.fulfill({ json: { errcode: 0, data } })
      if (p === '/v2/web/index') return r.fulfill(page(home))
      if (p.endsWith('/userinfo')) return json({ user_id: 42 })
      if (p.endsWith('/courses/list')) return json({ list: books })
      if (p.endsWith('/page-students')) {
        const cid = Number(u.searchParams.get('classroom_id'))
        const size = Number(u.searchParams.get('page_size') ?? 10)
        const n = Number(u.searchParams.get('page') ?? 1)
        const all = roster(cid, cid === 2 ? 134 : 68)
        return r.fulfill({
          json: {
            success: true,
            msg: '',
            data: {
              count: all.length,
              num_pages: Math.ceil(all.length / size),
              results: all.slice((n - 1) * size, n * size),
            },
          },
        })
      }
      if (p.startsWith('/v2/web/studentLog')) return r.fulfill(page(home))
      return r.abort()
    })
    const site =
      ctx.pages().find((p) => !p.url().startsWith('chrome-extension://')) ?? (await ctx.newPage())
    // 让扩展的下载走隔离配置里的默认目录，才能核对真实文件名与层级。
    const cdp = await ctx.newCDPSession(site)
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' })
    await site.goto(base + '/v2/web/index')
    // 课程页入口：按钮紧跟第二排筛选组，主次分明。
    await site.goto(base + '/v2/web/studentLog/1')
    await expect(site.locator('.log .radioTab > .el-radio-group')).toBeVisible({ timeout: 20000 })
    await expect(site.locator('ykt-course-actions button')).toHaveText(['导出课件', '查看成员'])
    const shots = process.env.YKT_SCREENSHOTS
    if (shots) {
      fs.mkdirSync(shots, { recursive: true })
      const group = await site.locator('.log .radioTab > .el-radio-group').boundingBox()
      await site.screenshot({
        path: path.resolve(shots, 'course-buttons.png'),
        clip: { x: group!.x - 8, y: group!.y - 10, width: 520, height: 52 },
      })
    }
    await site.getByRole('button', { name: '查看成员' }).click()
    const assistant = site.locator('ykt-assistant')
    await expect(assistant).toBeVisible()
    const drawer = site.frameLocator('ykt-assistant iframe')
    await expect(drawer.getByRole('link', { name: '课程成员' })).toBeVisible()
    // 课程页进入时带着课程上下文，直接落名单，跳过选课。
    await expect(drawer.locator('tbody tr')).toHaveCount(68, { timeout: 25000 })
    await expect(drawer.getByText('共 68 人')).toBeVisible()
    await expect(drawer.locator('.compact').first()).toBeVisible()
    // 侧栏窄屏隐藏学院列，班级降到姓名下方。
    await expect(drawer.locator('th.meta').first()).toBeHidden()
    // 头像：有地址的渲染真实图片，缺地址的退回姓氏首字。
    const first = drawer.locator('tbody tr').first()
    await expect(first.locator('.avatar img')).toHaveCount(0)
    await expect(first.locator('.avatar span')).toHaveText('学')
    const photo = drawer.locator('tbody tr .avatar img').first()
    await expect(photo).toBeVisible()
    // 外链图片解码要一帧以上，轮询等 naturalWidth 而非立即断言。
    await expect
      .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth), { timeout: 10000 })
      .toBeGreaterThan(0)
    if (shots)
      await drawer.locator('main').screenshot({ path: path.resolve(shots, 'drawer.png') })
    const search = drawer.getByRole('searchbox', { name: '搜索姓名、学号、班级或学院' })
    await search.fill('学生07')
    await expect(drawer.getByText('匹配 1 / 68 人')).toBeVisible()
    await expect(drawer.locator('tbody tr')).toHaveCount(1)
    await search.fill('信息学院')
    await expect(drawer.locator('tbody tr')).not.toHaveCount(0)
    if (shots)
      await drawer.locator('main').screenshot({ path: path.resolve(shots, 'drawer-search.png') })
    await search.fill('')
    // 换课程回到选课列表，再挑 134 人那门触发第二页。
    await drawer.getByRole('button', { name: /换课程/ }).click()
    await expect(drawer.getByText('选择课程后查看成员名单')).toBeVisible()
    await expect(drawer.locator('.line.folder')).toHaveCount(2)
    if (shots)
      await drawer.locator('main').screenshot({ path: path.resolve(shots, 'drawer-list.png') })
    await drawer.locator('.line.folder button.title').nth(1).click()
    await expect(drawer.getByText('共 134 人')).toBeVisible()
    await expect(drawer.locator('tbody tr')).toHaveCount(134)
    // 导出名单：交给后台登记任务并等浏览器写完，完成后在页面顶部提示。
    await drawer.getByRole('button', { name: '导出名单' }).click()
    await expect(site.locator('ykt-notification button')).toContainText('已保存 134 人的成员名单', {
      timeout: 20000,
    })
    if (shots) await site.screenshot({ path: path.resolve(shots, 'roster-toast.png') })
    const listed = () =>
      worker.evaluate(async () =>
        (await chrome.downloads.search({})).map((d) => ({
          state: d.state,
          filename: d.filename,
          error: d.error ?? '',
        })),
      )
    await expect.poll(async () => (await listed()).length, { timeout: 30000 }).toBeGreaterThan(0)
    await expect
      .poll(async () => (await listed())[0]?.state, { timeout: 30000 })
      .not.toBe('in_progress')
    const records = await listed()
    expect(records[0]!.error, JSON.stringify(records[0])).toBe('')
    expect(records[0]!.state).toBe('complete')
    expect(records[0]!.filename).toContain('成员名单')
    expect(records[0]!.filename.startsWith(target)).toBe(true)
    expect(records[0]!.filename.endsWith('.xlsx')).toBe(true)
    // xlsx 就是 zip 包，开头必须是 PK；134 人的文件不应小于几 KB。
    const book = fs.readFileSync(records[0]!.filename)
    expect(book.subarray(0, 2).toString('latin1')).toBe('PK')
    expect(book.length).toBeGreaterThan(4096)
    // 侧栏的下载任务也要列出这条名单，并能在窄屏里切换类型。
    await drawer.getByRole('link', { name: '下载任务' }).click()
    await expect(drawer.locator('.line.task')).toHaveCount(1, { timeout: 20000 })
    await expect(drawer.locator('.line.task')).toContainText('已保存')
    if (shots)
      await drawer.locator('main').screenshot({ path: path.resolve(shots, 'tasks-drawer.png') })
    // 管理页宽屏：四列全开。
    // 管理页宽屏：回到首页失去课程上下文，先出选课列表再进名单，四列全开。
    await site.goto(base + '/v2/web/index')
    const panel = await ctx.newPage()
    await panel.setViewportSize({ width: 1180, height: 800 })
    await panel.goto(origin + '/workspace.html#/members')
    await expect(panel.getByText('选择课程后查看成员名单')).toBeVisible({ timeout: 20000 })
    await expect(panel.locator('.line.folder button.title').first()).toBeVisible()
    await panel.locator('.line.folder button.title').first().click()
    await expect(panel.locator('tbody tr')).toHaveCount(68, { timeout: 20000 })
    await expect(panel.getByText('共 68 人')).toBeVisible()
    await expect(panel.locator('th.meta').first()).toBeVisible()
    await expect(panel.locator('tbody tr .avatar img').first()).toBeVisible()
    if (shots) await panel.screenshot({ path: path.resolve(shots, 'workspace.png') })
    // 下载任务：名单与课件同一份列表，按类型切换。
    await panel.goto(origin + '/workspace.html#/tasks')
    const rows = panel.locator('.line.task')
    await expect(rows).toHaveCount(1, { timeout: 20000 })
    await expect(rows.first()).toContainText('成员名单.xlsx')
    await expect(rows.first()).toContainText('已保存')
    await expect(rows.first()).toContainText('Python程序设计')
    const kinds = panel.getByRole('combobox', { name: '任务类型' })
    await kinds.selectOption('pdf')
    await expect(panel.getByText('暂无符合条件的下载任务')).toBeVisible()
    await kinds.selectOption('roster')
    await expect(rows).toHaveCount(1)
    if (shots) await panel.screenshot({ path: path.resolve(shots, 'tasks.png') })
    await panel.close()
  } finally {
    await ctx.close()
  }
})
