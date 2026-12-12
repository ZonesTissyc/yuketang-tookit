import { PDFDocument } from 'pdf-lib'
import type { Slide } from '../shared/model'

export async function fetchImage(url: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    try {
      const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        credentials: 'include',
        redirect: 'error',
      })
      if (res.ok) return await res.blob()
      if (res.status < 500 && res.status !== 429 && res.status !== 408)
        throw new RangeError('资源不可用 (' + res.status + ')')
      throw Error('服务暂时不可用')
    } catch (e) {
      if (signal.aborted || attempt >= 3 || e instanceof RangeError) throw e
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt))
    }
  }
}
async function addPage(pdf: PDFDocument, blob: Blob) {
  const bitmap = await createImageBitmap(blob)
  try {
    const { width, height } = bitmap
    if (!width || !height) throw Error('图片无效')
    const raw = new Uint8Array(await blob.arrayBuffer())
    let image
    if (raw[0] === 255 && raw[1] === 216) image = await pdf.embedJpg(raw)
    else if (raw[0] === 137 && raw[1] === 80) image = await pdf.embedPng(raw)
    else {
      const canvas = new OffscreenCanvas(width, height)
      const ctx = canvas.getContext('2d')
      if (!ctx) throw Error('浏览器无法转换图片')
      ctx.drawImage(bitmap, 0, 0)
      const png = await canvas.convertToBlob({ type: 'image/png' })
      image = await pdf.embedPng(await png.arrayBuffer())
    }
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height })
    await image.embed()
  } finally {
    bitmap.close()
  }
}
export async function render(slides: Slide[], signal: AbortSignal, progress: (n: number) => void) {
  if (!slides.length) throw Error('课件为空')
  const pdf = await PDFDocument.create()
  let done = 0
  // 一次最多暂存四张原图，下载完成顺序不影响 PDF 页序。
  for (let i = 0; i < slides.length; i += 4) {
    const batch = await Promise.all(
      slides.slice(i, i + 4).map(async (slide, j) => {
        try {
          const blob = await fetchImage(slide.cover, signal)
          progress(++done)
          return blob
        } catch {
          throw Error('第 ' + (i + j + 1) + ' 页下载失败')
        }
      }),
    )
    for (const [j, blob] of batch.entries()) {
      signal.throwIfAborted()
      try {
        await addPage(pdf, blob)
      } catch {
        throw Error('第 ' + (i + j + 1) + ' 页图片无法解析')
      }
    }
  }
  signal.throwIfAborted()
  progress(-1)
  const bytes = await pdf.save()
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
}
