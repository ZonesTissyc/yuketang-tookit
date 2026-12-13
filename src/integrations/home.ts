import type { Source } from '../shared/model'

// 只让首页组件重新读取学生课程。归档写入和账号校验始终在原有流程中完成。
export async function refreshHome(source: Source): Promise<boolean> {
  try {
    const [execution] = await chrome.scripting.executeScript({
      target: { tabId: source.tabId },
      world: 'MAIN',
      args: [source.origin],
      func: async (origin: string) => {
        if (location.origin !== origin || !/^\/v2\/web\/index\/?$/.test(location.pathname)) return true
        type Home = {
          $parent?: Home
          activeTab?: string
          originalTableData2?: unknown[]
          getList?: (identity: number) => Promise<void>
        }
        const root = document.querySelector('.index__view')
        const tabs = root?.querySelector('.el-tabs')
        for (const el of [root, tabs]) {
          let vm = (el as (Element & { __vue__?: Home }) | null)?.__vue__
          for (let i = 0; vm && i < 4; i++, vm = vm?.$parent) {
            if (
              vm.activeTab !== 'student' ||
              !Array.isArray(vm.originalTableData2) ||
              typeof vm.getList !== 'function'
            )
              continue
            const before = vm.originalTableData2
            const done = await Promise.race([
              Promise.resolve(vm.getList(2)).then(() => true),
              new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 5000)),
            ])
            if (!done) return false
            // 首页超过 20 门课时会先渲染首屏，约半秒后再以完整列表替换。
            if (before === vm.originalTableData2)
              await new Promise((resolve) => setTimeout(resolve, 650))
            return Array.isArray(vm.originalTableData2) && before !== vm.originalTableData2
          }
        }
        return false
      },
    })
    return execution?.result === true
  } catch {
    return false
  }
}
