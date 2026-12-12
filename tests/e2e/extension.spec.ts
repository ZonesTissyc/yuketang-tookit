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
      setTimeout(() => res.end(Buffer.from(encoded, 'base64')), delay)
    })
    await ctx.route('https://*.yuketang.cn/**', async (r) => {
      const u = new URL(r.request().url()),
        p = u.pathname
      const json = (data: unknown) => r.fulfill({ json: { errcode: 0, data } })
      if (p === '/v2/web/index')
        return r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<html lang="zh"><body><div class="el-tabs__header"><span class="el-tabs__item is-active">我听的课</span></div></body></html>',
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
    const manage = site.getByText('批量管理')
    await expect(manage).toHaveCount(1)
    const viewPromise = ctx.waitForEvent('page')
    await manage.click()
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
    if (!live) {
      await site.getByText('课程归档').click()
      await expect(page.getByRole('heading', { name: '课程归档' })).toBeVisible()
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
    await page.getByRole('link', { name: '课程归档' }).click()
    await page.getByRole('button', { name: '恢复', exact: true }).click()
    await page.getByRole('button', { name: '确认恢复' }).click()
    await expect(page.getByText('还没有已归档课程')).toBeVisible()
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
    await page.getByText('下载 3 份 PDF').click()

    const completed = page.getByRole('button', { name: '打开', exact: true })
    await expect(completed).toHaveCount(3, { timeout: 15000 })
    await snap('tasks')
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
    await expect(page.getByText(/第 [12] 页下载失败/)).toBeVisible()
    invalid = false
    await page.getByText('重试', { exact: true }).click()
    await expect(completed).toHaveCount(4)
    await site.evaluate(() => {
      history.pushState({}, '', '/v2/web/studentLog/1')
      document.body.innerHTML = '<div class="mainTab__header-inner">学习日志</div>'
    })
    await expect(site.getByText('导出课件')).toHaveCount(1)
    await site.goto(base + '/v2/web/student-lesson-report/1/10/2')
    const button = site.frameLocator('iframe').getByRole('button', { name: '保存 PDF' })
    await expect(button).toBeVisible()
    delay = 900
    await button.click()
    await page.getByText('取消', { exact: true }).first().click()
    await expect(page.locator('article .status').filter({ hasText: '已取消' })).toBeVisible()
    await page.close()
    await site.reload()
    await button.click()
    await expect(site.frameLocator('iframe').getByText('已加入下载')).toBeVisible()
    const reopened = await ctx.newPage()
    await reopened.goto(origin + '/workspace.html#/tasks')
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(5)
    expect(urls.some((url) => url.includes('/web/print'))).toBe(false)
    await reopened.getByRole('link', { name: '设置' }).click()
    await reopened.getByRole('switch').click()
    await expect(button).toHaveCount(0)
    await reopened.getByRole('switch').click()
    await expect(button).toBeVisible()
    await reopened.getByRole('link', { name: '下载任务' }).click()
    await button.click()
    await expect(site.frameLocator('iframe').getByText('已加入下载')).toBeVisible()
    await site.close()
    await expect(reopened.getByText('重新连接并恢复')).toBeVisible()
    const replacement = await ctx.newPage()
    await replacement.goto(base + '/v2/web/index')
    await reopened.getByText('重新连接并恢复').click()
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(6)
    expect(errors).toEqual([])
    // 在合成过程中停止后台，验证新实例能从 IndexedDB 接续未完成项。
    delay = 1800
    await reopened.getByRole('button', { name: '重新下载' }).first().click()
    await expect(reopened.locator('article .status').filter({ hasText: '获取图片' })).toBeVisible()
    const session = await ctx.newCDPSession(reopened)
    await session.send('ServiceWorker.enable')
    await session.send('ServiceWorker.stopAllWorkers')
    await reopened.reload()
    await expect(reopened.getByRole('button', { name: '打开', exact: true })).toHaveCount(7, {
      timeout: 15000,
    })
    expect((await reopened.evaluate(() => chrome.downloads.search({ state: 'complete' }))).length).toBe(
      7,
    )
  } finally {
    await ctx.close()
    server.close()
  }
})
