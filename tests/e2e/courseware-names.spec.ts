import { test, expect, chromium } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'

const root = path.resolve(process.env.BUILD_DIR || '.output/chrome-mv3')
const base = 'https://changjiang.yuketang.cn'

test('同一课堂多份课件在下载选项中显示各自文件名', async ({}, testInfo) => {
  test.setTimeout(60000)
  const profile = testInfo.outputPath('profile')
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true })
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: process.env.YKT_BROWSER || 'chromium',
    headless: true,
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root],
  })
  try {
    await ctx.route('https://*.yuketang.cn/**', async (r) => {
      const u = new URL(r.request().url()),
        p = u.pathname
      const json = (data: unknown) => r.fulfill({ json: { errcode: 0, data } })
      if (p.startsWith('/v2/web/student-lesson-report'))
        return r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<div class="lesson-header-left">课堂报告</div>',
        })
      if (p.endsWith('/userinfo')) return json({ user_id: 42 })
      if (p.endsWith('/courses/list'))
        return json({
          list: [
            {
              classroom_id: 1,
              name: '2026秋-[主修课程]现代分子生物学-0001(生信2401,生信2402)',
              teacher: { name: '夏老师' },
              term: '2026秋',
            },
          ],
        })
      if (p.includes('/logs/learn/'))
        return json({
          activities: [
            {
              type: 14,
              courseware_id: '10',
              title: '7 基因克隆的工具酶',
              create_time: Date.parse('2026-12-18'),
            },
          ],
          has_more: false,
        })
      if (p.endsWith('/review'))
        return json({ timelineList: [{ presentationId: 'p1' }, { presentationId: 'p2' }] })
      if (p.endsWith('/lesson-summary/student'))
        return json({
          presentations: [
            { id: 'p1', title: '基因克隆的工具酶（上）' },
            { id: 'p2', title: '基因克隆的工具酶（下）：酶切位点与载体构建' },
          ],
        })
      return r.abort()
    })
    const site = await ctx.newPage()
    await site.goto(base + '/v2/web/student-lesson-report/1/10/2')
    const action = site.getByRole('button', { name: '导出本次课件' })
    await expect(action).toBeVisible()
    await action.click()
    const drawer = site.frameLocator('ykt-assistant iframe')
    await expect(drawer.locator('.file')).toHaveCount(2)
    await expect(drawer.locator('.file').nth(0)).toContainText(
      '7 基因克隆的工具酶 · 基因克隆的工具酶（上）',
    )
    await expect(drawer.locator('.file').nth(1)).toContainText(
      '7 基因克隆的工具酶 · 基因克隆的工具酶（下）：酶切位点与载体构建',
    )
    await expect(drawer.getByText('课件 1')).toHaveCount(0)
    await expect(drawer.getByText('课件 2')).toHaveCount(0)
    await drawer.getByRole('searchbox').fill('酶切位点')
    await expect(drawer.locator('.file')).toHaveCount(1)
    await expect(drawer.locator('.file').first()).toContainText('酶切位点与载体构建')
    if (process.env.YKT_SCREENSHOTS)
      await site.screenshot({ path: path.resolve(process.env.YKT_SCREENSHOTS, 'courseware-names.png') })
  } finally {
    await ctx.close()
  }
})
