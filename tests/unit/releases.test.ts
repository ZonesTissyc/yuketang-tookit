import { expect, test } from 'vitest'
import { newer, releaseVersion, updateChannel, changelog } from '../../src/shared/releases'
import { version } from '../../package.json'

test('当前版本有离线更新摘要，按数字比较版本', () => {
  expect(changelog[0]?.version).toBe(version)
  expect(newer('1.10.0', '1.9.9')).toBe(true)
  expect(newer('1.1.0', '1.1.0')).toBe(false)
  expect(newer('0.6.0', '1.1.0')).toBe(false)
})
test('仅接受格式正确的正式发布版本', () => {
  const release = { tag_name: 'v1.2.3', draft: false, prerelease: false }
  expect(releaseVersion(release)).toBe('1.2.3')
  for (const invalid of [
    { draft: true },
    { prerelease: true },
    { tag_name: 'v1.2.3-beta' },
    { tag_name: 'https://example.org' },
  ])
    expect(() => releaseVersion({ ...release, ...invalid })).toThrow()
})
test('仅手动加载的扩展检查 GitHub', () => {
  expect(updateChannel('development', 'id').manual).toBe(true)
  expect(updateChannel('normal', 'imbcjaljdpbeegmdckaoefkalokkhfij').url).toContain('microsoftedge')
  expect(updateChannel('normal', 'id').url).toContain('chromewebstore')
})
