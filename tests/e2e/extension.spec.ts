import { test, expect, chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:https'
import { createHash, createPublicKey } from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import { PDFDocument } from 'pdf-lib'

const root = path.resolve(process.env.BUILD_DIR || '.output/chrome-mv3')
const base = 'https://changjiang.yuketang.cn'
const names = [
  '高等数学（上）',
  '生物信息学原理与实验方法专题研讨 · 人工智能与计算科学联合班',
  '计算机网络',
  '学术论文写作',
  '机器学习导引',
  '线性代数',
  '概率论与数理统计',
  '大学英语',
  '高级程序设计',
  '微观经济学',
  '数据结构与算法',
  '数字信号处理',
]
const times = ['2026-09-01', '2026-10-02']
const lessons = ['极限与连续', '导数与微分']
const books = names.map((name, i) => ({
  name,
  teacher: { name: ['陈老师', '周老师', '王老师', '刘老师'][i % 4] },
  term: i % 2 ? '2026春' : '2026秋',
  classroom_id: i + 1,
}))
test('真实扩展的双入口、选择范围、归档与文件下载', async ({}, testInfo) => {
  const target = testInfo.outputPath('files')
  fs.mkdirSync(target, { recursive: true })
  const key = path.join(target, 'test.key'),
    cert = path.join(target, 'test.crt')
  fs.writeFileSync(path.join(target, 'test.cnf'), '[req]\ndistinguished_name=dn\n[dn]\n')
  execFileSync(
    'openssl',
    [
      'req',
      '-config',
      'test.cnf',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-keyout',
      'test.key',
      '-out',
      'test.crt',
      '-days',
      '1',
      '-nodes',
      '-subj',
      '/CN=images-test.yuketang.cn',
    ],
    { cwd: target, stdio: 'pipe' },
  )
  const spki = createHash('sha256')
    .update(createPublicKey(fs.readFileSync(cert)).export({ type: 'spki', format: 'der' }))
    .digest('base64')
  let invalid = false,
    delay = 0
  let holdImages: Promise<void> | undefined
  let releaseImages: (() => void) | undefined
  const server = createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) })
  fs.unlinkSync(key)
  fs.unlinkSync(cert)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as { port: number }).port
  const images = 'https://images-test.yuketang.cn:' + port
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
    args: [
      '--host-resolver-rules=MAP images-test.yuketang.cn 127.0.0.1',
      '--ignore-certificate-errors-spki-list=' + spki,
      '--disable-extensions-except=' + root,
      '--load-extension=' + root,
    ],
  })
  try {
    const errors: string[] = []
    const urls: string[] = []
    ctx.on('page', (page) => {
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('framenavigated', (f) => urls.push(f.url()))
    })
    const isWorker = (sw: { url: () => string }) => sw.url().endsWith('/background.js')
    const worker =
      ctx.serviceWorkers().find(isWorker) ??
      (await ctx.waitForEvent('serviceworker', { predicate: isWorker }))
    const ext = new URL(worker.url()).host
    const origin = 'chrome-extension://' + ext
    const live = process.env.YKT_FIXTURES
      ? JSON.parse(fs.readFileSync(process.env.YKT_FIXTURES, 'utf8'))
      : null
    let releaseChecks = 0
    await ctx.route(
      'https://api.github.com/repos/ZonesTissyc/yuketang-tookit/releases/latest',
      (route) => {
        releaseChecks++
        return route.fulfill({
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: { tag_name: 'v9.9.9', draft: false, prerelease: false },
        })
      },
    )
    const guidePage = () => ctx.pages().find((p) => p.url() === origin + '/guide.html')
    await expect.poll(() => !!guidePage()).toBe(true)
    const guide = guidePage()!
    await expect(guide.getByText('导出课堂课件')).toBeVisible()
    await expect
      .poll(() => guide.evaluate(() => Array.from(document.images).every((i) => i.naturalWidth > 0)))
      .toBe(true)
    if (!live && process.env.YKT_SCREENSHOTS) {
      fs.mkdirSync(process.env.YKT_SCREENSHOTS, { recursive: true })
      await guide.screenshot({
        path: path.resolve(process.env.YKT_SCREENSHOTS, 'guide.png'),
        fullPage: true,
      })
    }
    for (const width of [768, 360]) {
      await guide.setViewportSize({ width, height: 720 })
      expect(await guide.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await guide.getByText('更新日志').click()
    await expect(guide.getByText('当前安装版本', { exact: false })).toBeVisible()
    if (!live && process.env.YKT_SCREENSHOTS)
      await guide.screenshot({
        path: path.resolve(process.env.YKT_SCREENSHOTS, 'changelog.png'),
        fullPage: true,
      })
    await guide.setViewportSize({ width: 1280, height: 720 })
    await guide.close()
    const site = ctx.pages()[0]!
    // 使用隔离配置中的下载目录，核对真实文件名和层级。
    const cdp = await ctx.newCDPSession(site)
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' })
    const pictures = await site.evaluate(() =>
      [
        [1280, 720],
        [720, 1280],
      ].map(([w, h]) => {
        const canvas = document.createElement('canvas')
        canvas.width = w!
        canvas.height = h!
        const paint = canvas.getContext('2d')!
        paint.fillStyle = '#fcfcfc'
        paint.fillRect(0, 0, w!, h!)
        paint.fillStyle = '#212121'
        paint.font = '50px sans-serif'
        paint.fillText('Lecture ' + w, 100, 150)
        return canvas.toDataURL('image/png').split(',')[1]!
      }),
    )
    const archived = new Set<number>()
    server.on('request', (req, res) => {
      const p = req.url!
      if (invalid) {
        res.writeHead(404)
        res.end()
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', live ? 'image/jpeg' : 'image/png')
      const encoded = live ? live.pictures[p] : pictures[p.endsWith('1') ? 0 : 1]!
      void Promise.resolve(holdImages).then(() =>
        setTimeout(() => res.end(Buffer.from(encoded, 'base64')), delay),
      )
    })
    await ctx.route('https://*.yuketang.cn/**', async (r) => {
      const u = new URL(r.request().url()),
        p = u.pathname
      const json = (data: unknown) => r.fulfill({ json: { errcode: 0, data } })
      if (p === '/v2/web/index')
        return r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<html lang="zh"><style>body{font:14px "Microsoft Yahei";margin:0;background:#f1f4ff;color:#15254b}.el-tabs__header{background:white;padding:16px 32px;font-weight:bold}main{padding:24px 32px}.index_search_container{display:flex;width:272px;height:32px;background:white;border:1px solid #cddcff;align-items:center;border-radius:6px;margin-bottom:16px}input{border:0;margin-left:10px}</style><body><div class="el-tabs__header"><span class="el-tabs__item is-active">我听的课</span></div><main><div class="index_search_container"><input placeholder="搜索课程"></div></main></body></html>',
        })
      if (p.startsWith('/m/v2/lesson'))
        return r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<div class="right-btn-wrapper"><button class="print-btn">打印课件</button></div>',
        })
      if (p.startsWith('/v2/web/student-lesson'))
        return r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<div class="lesson-header-left">课堂报告</div><iframe src="/m/v2/lesson/student/10/overview"></iframe>',
        })
      if (p.startsWith('/images/')) {
        await holdImages
        if (delay) await new Promise((res) => setTimeout(res, delay))
        if (invalid) return r.fulfill({ status: 404 })
        if (live)
          return r.fulfill({ body: Buffer.from(live.pictures[p], 'base64'), contentType: 'image/jpeg' })
        return r.fulfill({
          body: Buffer.from(pictures[p.endsWith('1') ? 0 : 1]!, 'base64'),
          contentType: 'image/png',
        })
      }
      if (live && live.responses[p + u.search])
        return r.fulfill({
          json: JSON.parse(
            JSON.stringify(live.responses[p + u.search]).replaceAll('FIXTURE_ROOT', images),
          ),
        })
      if (p.endsWith('/userinfo')) return json({ user_id: 42 })
      if (p.endsWith('/courses/list'))
        return json({ list: books.filter((b) => !archived.has(b.classroom_id)) })
      if (p.endsWith('/classroom_archive_set')) {
        const { classroom_id, action } = r.request().postDataJSON()
        if (action) archived.add(classroom_id)
        else archived.delete(classroom_id)
        return json({})
      }
      if (p.endsWith('/classroom_archive'))
        return json({ classrooms: books.filter((b) => archived.has(b.classroom_id)) })
      if (p.includes('/logs/learn/'))
        return json({
          activities: lessons.map((title, i) => ({
            type: 14,
            courseware_id: String(i + 10),
            title,
            create_time: Date.parse(times[i]!),
          })),
          has_more: false,
        })
      if (p.endsWith('/review'))
        return json({
          timelineList: [
            { presentationId: u.searchParams.get('lesson_id') + '000' },
            { pres: u.searchParams.get('lesson_id') + '000' },
          ],
        })
      if (p.endsWith('/presentation'))
        return json({
          presentation: { title: '课堂讲义' },
          slides: [2, 1].map((index) => ({ index, cover: images + '/images/' + index })),
        })
      return r.abort()
    })
    await site.goto(base + '/v2/web/index')
    const manage = site.getByRole('button', { name: '批量导出课件' })
    await expect(manage).toHaveCount(1)
    const drawer = site.frameLocator('ykt-assistant iframe')
    const assistant = site.locator('ykt-assistant')
    const waitForDrawer = async () => {
      await expect(assistant).toBeVisible()
      await assistant.evaluate(async (host) => {
        await Promise.all(host.getAnimations().map((animation) => animation.finished))
      })
    }
    await expect(site.locator('ykt-course-actions button')).toHaveText([
      '雨课堂工具助手',
      '批量导出课件',
      '课程归档',
    ])
    const search = await site.locator('.index_search_container').boundingBox()
    const actionBox = await manage.boundingBox()
    expect(Math.abs(search!.y - actionBox!.y)).toBeLessThan(3)
    if (!live && process.env.YKT_SCREENSHOTS)
      await site.screenshot({
        path: path.resolve(process.env.YKT_SCREENSHOTS, 'home.png'),
        clip: { x: search!.x - 10, y: search!.y - 10, width: 724, height: 52 },
      })
    expect(actionBox!.x).toBeGreaterThan(search!.x + search!.width)
    await manage.click()
    await waitForDrawer()
    await expect(drawer.locator('tbody tr').first()).toBeVisible()
    await expect(drawer.getByText('欢迎使用雨课堂工具助手')).toBeVisible()
    await expect(drawer.locator('.new-release')).toBeVisible()
    if (!live && process.env.YKT_SCREENSHOTS)
      await drawer
        .locator('main')
        .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'welcome.png') })
    const tutorial = ctx.waitForEvent('page', { timeout: 8000 })
    await drawer.getByText('查看使用指南').click()
    const tutorialTab = await tutorial
    await expect(tutorialTab).toHaveURL(origin + '/guide.html')
    await tutorialTab.close()
    await expect(drawer.locator('.release-prompt')).toHaveCount(0)
    await worker.evaluate(() =>
      chrome.storage.local.set({ releasePrompt: chrome.runtime.getManifest().version }),
    )
    await expect(drawer.getByText(/已更新至 v/)).toBeVisible()
    if (!live && process.env.YKT_SCREENSHOTS)
      await drawer
        .locator('main')
        .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'updated.png') })
    await drawer.getByText('我知道了').click()
    await expect(drawer.locator('.project-links img')).toHaveJSProperty('naturalWidth', 150)
    const projectLinks = [
      ['在 GitHub 查看项目', 'https://github.com/ZonesTissyc/yuketang-tookit'],
      ['访问作者的个人博客', 'https://blog.ztcdream.com/'],
    ] as const
    for (const [name, url] of projectLinks) {
      await ctx.route(url, (route) => route.fulfill({ body: 'OK' }))
      const opened = ctx.waitForEvent('page')
      await drawer.getByRole('link', { name }).click()
      const tab = await opened
      await expect(tab).toHaveURL(url)
      await tab.close()
    }
    expect(ctx.pages()).toHaveLength(1)
    if (!live) {
      await drawer.getByRole('link', { name: '设置' }).click()
      const settings = drawer.locator('.settings')
      await expect(settings.getByText(/发现新版本 v9.9.9/)).toBeVisible()
      await settings.getByText('忽略此版本').click()
      await expect(settings.getByText(/发现新版本/)).toHaveCount(0)
      await expect(drawer.locator('.new-release')).toHaveCount(0)
      for (const [name, suffix] of [
        ['使用指南', ''],
        ['更新日志', '#updates'],
      ] as const) {
        const opened = ctx.waitForEvent('page')
        await settings.getByRole('link', { name }).click()
        const tab = await opened
        await expect(tab).toHaveURL(origin + '/guide.html' + suffix)
        await tab.close()
      }
      for (const [name, url] of [
        ['GitHub 仓库', projectLinks[0][1]],
        ['作者博客', projectLinks[1][1]],
      ] as const) {
        await site.bringToFront()
        const opened = ctx.waitForEvent('page', { timeout: 8000 })
        await settings.getByRole('link', { name, exact: true }).click()
        const tab = await opened
        await expect(tab).toHaveURL(url)
        await tab.close()
      }
      await expect(settings.getByText(/不以营利为目的/)).toBeVisible()
      if (process.env.YKT_SCREENSHOTS)
        await settings.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'settings.png') })
      await drawer.getByRole('link', { name: '课件导出' }).click()
      await drawer.locator('tbody input').first().check()
      await drawer.getByRole('searchbox').fill('高等')
      await drawer.getByTitle('关闭侧栏').click()
      await expect(assistant).toBeHidden()
      await site.getByText('雨课堂工具助手').click()
      await waitForDrawer()
      await expect(drawer.getByRole('searchbox')).toHaveValue('高等')
      await drawer.getByRole('searchbox').clear()
      await drawer.locator('tbody input').nth(1).check()
      await drawer.getByText('选择课件').click()
      await expect(drawer.locator('.folder')).toHaveCount(2)
      await expect(drawer.locator('.file')).toHaveCount(4)
      await drawer.getByLabel('选择当前课件').check()
      await expect(drawer.locator('#download-location')).toContainText('课件导出 / 各课程文件夹')
      if (process.env.YKT_SCREENSHOTS)
        await drawer
          .locator('main')
          .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'batch.png') })
      if (process.env.YKT_SCREENSHOTS)
        await site.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'drawer.png') })
      await drawer.getByRole('searchbox').press('Escape')
      await expect(assistant).toBeHidden()
      await site.getByText('雨课堂工具助手').click()
      await waitForDrawer()
      await expect(drawer.getByText('已选 4 份')).toBeVisible()
      await drawer.getByTitle('固定侧栏', { exact: true }).click()
      await site.mouse.click(5, 5)
      await expect(assistant).toBeVisible()
      await drawer.getByTitle('取消固定').click()
      await site.mouse.click(5, 5)
      await expect(assistant).toBeHidden()
      await site.getByText('课程归档').click()
      await expect(drawer.getByText('在读课程')).toBeVisible()
      await manage.click()
      await expect(drawer.locator('tbody tr')).toHaveCount(names.length)
    }
    if (!live) {
      await site.evaluate(() => {
        const home = document.querySelector('main')!
        home.classList.add('index__view')
        Object.assign(home, {
          __vue__: {
            activeTab: 'student',
            originalTableData2: [] as unknown[],
            async getList(identity: number) {
              const res = await fetch('/v2/api/web/courses/list?identity=' + identity)
              const { data } = await res.json()
              this.originalTableData2 = data.list
              home.dataset.courseCount = String(this.originalTableData2.length)
            },
          },
        })
      })
      await drawer.getByTitle('关闭侧栏').click()
      await site.locator('.index_search_container input').fill('高等')
      await site.getByText('课程归档').click()
      await expect(drawer.locator('tbody input:checked')).toHaveCount(0)
      await drawer.locator('tbody input').first().check()
      await drawer.getByText('归档', { exact: true }).click()
      if (process.env.YKT_SCREENSHOTS)
        await drawer
          .getByRole('dialog')
          .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'archive.png') })
      await drawer.getByText('确认归档', { exact: true }).click()
      const result = site.locator('ykt-notification button')
      await expect(result).toContainText('归档成功 1 门')
      await expect(site.locator('main')).toHaveAttribute('data-course-count', String(names.length - 1))
      await expect(assistant).toBeVisible()
      await result.click()
      await drawer.getByText('已归档', { exact: true }).click()
      await drawer.getByRole('button', { name: '恢复', exact: true }).click()
      await drawer.getByText('确认恢复', { exact: true }).click()
      await expect(result).toContainText('恢复成功 1 门')
      await expect(site.locator('main')).toHaveAttribute('data-course-count', String(names.length))
      await expect(site.locator('.index_search_container input')).toHaveValue('高等')
      await expect(assistant).toBeVisible()
      const shownAt = Date.now()
      await expect(result).toHaveCount(0, { timeout: 5500 })
      expect(Date.now() - shownAt).toBeGreaterThan(3500)
      expect(archived.size).toBe(0)
      await manage.click()
      await site.getByRole('separator').press('ArrowLeft')
      await expect(assistant).toHaveCSS('width', '464px')
    }
    const viewPromise = ctx.waitForEvent('page')
    await drawer.getByTitle('在新标签页打开').click()
    const page = await viewPromise
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 180))
    })
    await page.setViewportSize({ width: 1366, height: 860 })
    const rows = page.locator('tbody tr')
    await expect(rows.first()).toBeVisible()
    const snap = async (name: string) => {
      if (!live && process.env.YKT_SCREENSHOTS) {
        fs.mkdirSync(process.env.YKT_SCREENSHOTS, { recursive: true })
        await page.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, name + '.png') })
      }
    }
    await snap('courses')
    expect(releaseChecks).toBe(1)
    for (const [name, url] of projectLinks) {
      const link = page.getByRole('link', { name })
      await expect(link).toBeVisible()
      await expect(link).toHaveAttribute('href', url)
    }
    if (!live) {
      await site.getByText('课程归档').click()
      await expect(drawer.getByText('在读课程')).toBeVisible()
      await drawer.getByTitle('关闭侧栏').click()
      expect(ctx.pages().length).toBe(2)
      await page.getByRole('link', { name: '我的课程' }).click()
    }
    const checks = page.locator('tbody input')
    if (live) {
      await checks.nth(0).check()
      await checks.nth(1).check()
      await page.getByText('选择课件', { exact: true }).click()
      await expect(page.locator('.file')).toHaveCount(live.total)
      await page.locator('.file input').first().check()
      await page.getByText('下载 1 份 PDF', { exact: true }).click()
      await expect(page.getByRole('button', { name: '打开', exact: true })).toHaveCount(1, {
        timeout: 30000,
      })
      await page.getByRole('link', { name: '课件管理' }).click()
      await page.getByLabel('选择当前课件').check()
      await page.getByText('仅下载未下载项').click()
      await expect(page.getByRole('button', { name: '打开', exact: true })).toHaveCount(live.total, {
        timeout: 60000,
      })
      const records = await page.evaluate(async () => chrome.downloads.search({ state: 'complete' }))
      expect(records.length).toBe(live.total)
      for (const r of records) {
        const pdf = await PDFDocument.load(fs.readFileSync(r.filename))
        const sizes = pdf.getPages().map((p) => p.getSize())
        console.log('PDF', sizes.length, sizes[0])
        expect(live.sizes).toContainEqual(sizes)
        expect(r.filename).toContain(path.join('雨课堂(yuketang-tookit)', '课件导出'))
      }
      expect(urls.some((u) => u.includes('/web/print'))).toBe(false)
      return
    }
    await expect(checks).toHaveCount(names.length)
    await page.getByRole('searchbox').fill('高等')
    await page.getByLabel('全选当前课程').check()
    await expect(page.getByText('已选 1 门')).toBeVisible()
    await page.getByRole('searchbox').fill('网络')
    await expect(page.getByText('1 门不在当前结果')).toBeVisible()
    await page.getByRole('searchbox').clear()
    await page.getByText('归档', { exact: true }).click()
    await expect(page.getByRole('dialog')).toContainText(names[0]!)
    expect(archived.size).toBe(0)
    await snap('archive-confirm')
    await page.getByRole('button', { name: '确认归档' }).click()
    await expect(rows).toHaveCount(names.length - 1)
    await page.locator('ykt-notification button').click()
    await page.getByRole('link', { name: '课程归档' }).click()
    await page.getByRole('button', { name: '恢复', exact: true }).click()
    await page.getByRole('button', { name: '确认恢复' }).click()
    await expect(page.getByText('还没有已归档课程')).toBeVisible()
    await page.locator('ykt-notification button').click()
    expect(archived.size).toBe(0)
    await page.getByRole('link', { name: '我的课程' }).click()
    await checks.first().check()
    await checks.nth(1).check()
    await page.getByText('选择课件', { exact: true }).click()
    await expect(page.locator('.file')).toHaveCount(4)
    await page.getByLabel('选择当前课件').check()
    await page.locator('.file input').nth(1).uncheck()
    await page.getByLabel('开始日期').fill('2026-08-01')
    await expect(page.getByText('已选 3 份')).toBeVisible()
    await page.getByLabel('开始日期').blur()
    await page.mouse.move(1, 1)
    await snap('files')
    for (const width of [880, 420]) {
      await page.setViewportSize({ width, height: 760 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      if (width === 420) await snap('narrow')
    }
    await page.setViewportSize({ width: 1366, height: 860 })
    holdImages = new Promise<void>((resolve) => {
      releaseImages = resolve
    })
    await page.getByText('下载 3 份 PDF').click()
    const notification = page.locator('ykt-notification button')
    await expect(notification).toContainText('开始下载 3 份课件')
    await expect(notification).toHaveCSS('animation-name', 'pop-in, fade-out')
    await notification.click()
    await site.bringToFront()
    await site.getByText('雨课堂工具助手').click()
    await waitForDrawer()
    await expect(drawer.locator('article')).toHaveCount(3)
    await expect(drawer.getByText('进行中 · 3 份')).toBeVisible()
    if (process.env.YKT_SCREENSHOTS)
      await drawer
        .locator('main')
        .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'ongoing.png') })
    await manage.click()
    await expect(drawer.locator('tbody tr')).toHaveCount(names.length)
    await site.evaluate(() => {
      history.pushState({}, '', '/v2/web/studentLog/3')
      document.body.innerHTML =
        '<div class="log"><div class="radioTab"><div class="el-radio-group">公告</div></div></div>'
    })
    await site.getByText('导出课件').click()
    await expect(drawer.locator('.folder')).toContainText(names[2]!)
    await site.evaluate(() => history.pushState({}, '', '/v2/web/studentLog/1'))
    await expect(assistant).toBeHidden()
    await site.getByText('导出课件').click()
    await waitForDrawer()
    await expect(drawer.locator('article')).toHaveCount(1)
    await expect(drawer.locator('.course-name')).toHaveText(names[0]!)
    await expect(drawer.locator('article')).toContainText(lessons[0]!)
    await expect(drawer.getByText('取消本课下载')).toBeVisible()
    if (process.env.YKT_SCREENSHOTS)
      await drawer
        .locator('main')
        .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'ongoing-course.png') })
    await drawer.getByRole('link', { name: '全部任务' }).click()
    await expect(drawer.locator('article')).toHaveCount(3)
    await site.getByText('导出课件').click()
    await expect(drawer.locator('article')).toHaveCount(1)
    releaseImages?.()
    await drawer.getByTitle('关闭侧栏').click()
    await page.bringToFront()

    const completed = page.getByRole('button', { name: '打开', exact: true })
    await expect(page.locator('ykt-notification button')).toContainText('已下载 3 份', {
      timeout: 15000,
    })
    await page.locator('ykt-notification button').click()
    await expect(completed).toHaveCount(3, { timeout: 15000 })
    await snap('tasks')
    await expect(page.getByRole('button', { name: '显示所在文件夹' })).toHaveCount(3)
    if (!live && process.env.YKT_SCREENSHOTS)
      await page
        .locator('article')
        .first()
        .screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'result.png') })
    const results = await page.evaluate(() => chrome.downloads.search({ state: 'complete' }))
    expect(results).toHaveLength(3)
    for (const item of results) {
      expect(item.filename).toContain(path.join('雨课堂(yuketang-tookit)', '课件导出'))
      const doc = await PDFDocument.load(fs.readFileSync(item.filename))
      expect(doc.getPages().map((p) => p.getSize())).toEqual([
        { width: 1280, height: 720 },
        { width: 720, height: 1280 },
      ])
    }
    await page.getByRole('link', { name: '课件管理' }).click()
    await page.getByLabel('选择当前课件').check()
    invalid = true
    await page.getByText('仅下载未下载项').click()
    await expect(notification).toContainText('开始下载 1 份课件')
    await notification.click()
    await expect(page.getByText(/第 [12] 页下载失败/)).toBeVisible()
    await expect(page.locator('ykt-notification button')).toContainText('失败 1 份，跳过 3 份')
    await page.locator('ykt-notification button').click()
    invalid = false
    await page.getByText('重试', { exact: true }).click()
    await expect(notification).toContainText('开始下载 1 份课件')
    await notification.click()
    await expect(completed).toHaveCount(4)
    await expect(page.locator('ykt-notification button')).toContainText('已下载 1 份')
    await site.bringToFront()
    await site.evaluate(() => {
      history.pushState({}, '', '/v2/web/studentLog/1')
      document.body.innerHTML =
        '<div class="mainTab__header-inner">学习日志</div><div class="log"><div class="radioTab" style="display:flex;align-items:center;justify-content:space-between;margin:30px"><div class="el-radio-group">全部日志　课堂　线上学习　试卷　公告</div><div>日志丢失？</div></div></div>'
    })
    await expect(site.getByText('导出课件')).toHaveCount(1)
    await site.getByText('导出课件').click()
    await waitForDrawer()
    await expect(drawer.getByRole('heading')).toBeVisible()
    await expect(assistant).toHaveCSS('width', '464px')
    await expect(drawer.locator('.folder')).toHaveCount(1)
    await expect(drawer.locator('.folder')).toContainText(names[0]!)
    await expect(drawer.locator('.file')).toHaveCount(2)
    await expect(drawer.locator('input:checked')).toHaveCount(0)
    await expect(drawer.getByText('重新选课')).toHaveCount(0)
    await expect(drawer.locator('.file .status').first()).toHaveText('已下载')
    await drawer.locator('label.fresh').click()
    await expect(drawer.locator('.file')).toHaveCount(0)
    await drawer.locator('label.fresh').click()
    await drawer.getByLabel('选择当前课件').check()
    await expect(drawer.getByText('下载 2 份 PDF')).toBeVisible()
    await expect(drawer.locator('#download-location')).toContainText('课件导出 / 高等数学（上）')
    if (process.env.YKT_SCREENSHOTS)
      await site.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'single.png') })
    await site.evaluate(() => {
      const added: string[] = []
      new MutationObserver((records) => {
        for (const r of records)
          for (const n of r.addedNodes)
            if (n instanceof HTMLElement && n.matches('ykt-notification'))
              added.push(n.shadowRoot!.textContent!)
      }).observe(document.body, { childList: true })
      Object.assign(window, { added })
    })
    await drawer.getByText('下载 2 份 PDF').click()
    await expect(assistant).toBeHidden()
    const toast = site.locator('ykt-notification button')
    await expect(toast).toContainText('开始下载 2 份课件')
    await expect(toast).toContainText('浏览器下载目录')
    if (process.env.YKT_SCREENSHOTS)
      await toast.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'started.png') })
    await expect(toast).toContainText('已下载 2 份')
    await expect(toast).toContainText('浏览器下载目录')
    if (process.env.YKT_SCREENSHOTS)
      await site.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'notice.png') })
    expect(await site.evaluate(() => Reflect.get(window, 'added').length)).toBe(2)
    await toast.click()
    await expect(toast).toHaveCount(0)
    await expect(completed).toHaveCount(6)
    await site.evaluate(() => history.pushState({}, '', '/v2/web/studentLog/2'))
    await expect(assistant).toBeHidden()
    await site.getByText('导出课件').click()
    await expect(drawer.locator('.folder')).toHaveCount(1)
    await expect(drawer.locator('.folder')).toContainText(names[1]!)
    await expect(drawer.locator('input:checked')).toHaveCount(0)
    await site.goto(base + '/v2/web/student-lesson-report/1/10/2')
    const lessonAction = site.getByRole('button', { name: '导出本次课件' })
    await expect(lessonAction).toBeVisible()
    // 课件预览子页面不再注入“保存 PDF”按钮。
    await expect(site.frameLocator('iframe').locator('ykt-course-actions')).toHaveCount(0)
    delay = 6000
    await site.emulateMedia({ reducedMotion: 'reduce' })
    await lessonAction.click()
    await waitForDrawer()
    await expect(drawer.locator('.file')).toHaveCount(1)
    await drawer.locator('.file input').check()
    if (!live && process.env.YKT_SCREENSHOTS)
      await site.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'lesson.png') })
    await drawer.getByText('下载 1 份 PDF').click()
    await expect(assistant).toBeHidden()
    await expect(toast).toContainText('开始下载 1 份课件')
    await expect(toast).toHaveCSS('animation-name', 'none')
    await toast.click()
    await page.bringToFront()
    await expect(page.locator('article .status').filter({ hasText: '获取图片' })).toBeVisible()
    await page.getByText('取消', { exact: true }).first().click()
    await expect(page.locator('article .status').filter({ hasText: '已取消' })).toBeVisible()
    await expect(site.locator('ykt-notification button')).toContainText('已取消 1 份')
    await expect(site.locator('ykt-notification button')).not.toContainText('浏览器下载目录')
    expect(
      await page.evaluate(async () => (await chrome.downloads.search({ state: 'complete' })).length),
    ).toBe(6)
    delay = 900
    await page.close()
    await site.reload()
    await lessonAction.click()
    await waitForDrawer()
    await expect(drawer.locator('.file')).toHaveCount(1)
    await drawer.locator('.file input').check()
    await drawer.getByText('下载 1 份 PDF').click()
    await expect(assistant).toBeHidden()
    await expect(toast).toContainText('开始下载 1 份课件')
    const reopened = await ctx.newPage()
    await reopened.goto(origin + '/workspace.html#/tasks')
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(7)
    expect(urls.some((url) => url.includes('/web/print'))).toBe(false)
    await reopened.getByRole('link', { name: '设置' }).click()
    await reopened.getByRole('switch').click()
    await expect(lessonAction).toHaveCount(0)
    await reopened.getByRole('switch').click()
    await expect(lessonAction).toBeVisible()
    await reopened.getByRole('link', { name: '下载任务' }).click()
    await lessonAction.click()
    await waitForDrawer()
    await expect(drawer.locator('.file')).toHaveCount(1)
    await drawer.locator('.file input').check()
    await drawer.getByText('下载 1 份 PDF').click()
    await expect(assistant).toBeHidden()
    await expect(toast).toContainText('开始下载 1 份课件')
    await site.close()
    await expect(reopened.getByText('重新连接并恢复')).toBeVisible()
    const replacement = await ctx.newPage()
    await replacement.goto(base + '/v2/web/index')
    await reopened.getByText('重新连接并恢复').click()
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(8)
    expect(errors).toEqual([])
    // 在合成过程中停止后台，验证新实例能从 IndexedDB 接续未完成项。
    delay = 1800
    await reopened.getByRole('button', { name: '重新下载' }).first().click()
    await expect(reopened.locator('article .status').filter({ hasText: '获取图片' })).toBeVisible()
    const session = await ctx.newCDPSession(reopened)
    await session.send('ServiceWorker.enable')
    await session.send('ServiceWorker.stopAllWorkers')
    await reopened.reload()
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(9, {
      timeout: 15000,
    })
    expect((await reopened.evaluate(() => chrome.downloads.search({ state: 'complete' }))).length).toBe(
      9,
    )
  } finally {
    releaseImages?.()
    await ctx.close()
    server.close()
  }
})
