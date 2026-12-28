// Display-only rasterisation of SVG artwork.
// SVG images with filters (film grain, haze) are expensive when the browser re-rasterises them for every thumbnail
// and every zoom level, so each SVG asset is rendered once into a bitmap blob and that bitmap is used on screen.
// The deck itself keeps the original (tiny) SVG; exports use their own raster step.
const cache = new Map() // dataUrl -> blob URL
const pending = new Map() // dataUrl -> Promise

export const isSvg = (u) => typeof u === 'string' && u.startsWith('data:image/svg+xml')

export function cachedRaster(dataUrl) { return cache.get(dataUrl) || null }

export function rasterForDisplay(dataUrl) {
  if (cache.has(dataUrl)) return Promise.resolve(cache.get(dataUrl))
  if (pending.has(dataUrl)) return pending.get(dataUrl)
  const p = new Promise((res) => {
    const img = new Image()
    img.onload = async () => {
      try {
        const nw = img.naturalWidth || 1600, nh = img.naturalHeight || 1000
        const k = 1440 / Math.max(nw, nh)
        const cw = Math.max(1, Math.round(nw * k)), ch = Math.max(1, Math.round(nh * k))
        const cv = document.createElement('canvas')
        cv.width = cw; cv.height = ch
        const ctx = cv.getContext('2d')
        ctx.drawImage(img, 0, 0, cw, ch)
        const sm = document.createElement('canvas'); sm.width = 24; sm.height = 24
        const sc = sm.getContext('2d'); sc.drawImage(cv, 0, 0, 24, 24)
        const d = sc.getImageData(0, 0, 24, 24).data
        let opaque = true
        for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { opaque = false; break }
        const blob = await new Promise((r) => cv.toBlob(r, opaque ? 'image/jpeg' : 'image/png', 0.9))
        const url = blob ? URL.createObjectURL(blob) : dataUrl
        cache.set(dataUrl, url)
        res(url)
      } catch { res(dataUrl) }
    }
    img.onerror = () => res(dataUrl)
    img.src = dataUrl
  })
  pending.set(dataUrl, p)
  return p
}
