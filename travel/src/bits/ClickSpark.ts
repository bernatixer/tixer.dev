// Adapted from https://reactbits.dev/animations/click-spark
const colors = ['#b695ff', '#fdfbf9', '#77deb6', '#6eaaff']

export function clickSpark(ring: HTMLElement) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = canvas.height = 80 * ratio
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);width:80px;height:80px;pointer-events:none'
  ring.appendChild(canvas)
  ctx.scale(ratio, ratio)
  ctx.translate(40, 40)
  ctx.lineCap = 'round'
  ctx.lineWidth = 2

  const sparks = Array.from({ length: 12 }, (_, i) => ({
    angle: (2 * Math.PI * i) / 12,
    reach: 12 + Math.random() * 8,
    color: colors[i % colors.length],
  }))
  const start = performance.now()
  const frame = (now: number) => {
    const p = Math.max(0, (now - start) / 200)
    if (p >= 1 || !canvas.isConnected) {
      canvas.remove()
      return
    }
    ctx.clearRect(-40, -40, 80, 80)
    ctx.globalAlpha = 1 - p ** 3
    for (const { angle, reach, color } of sparks) {
      const distance = 17 + reach * (1 - (1 - p) ** 2)
      const length = 9 * (1 - p) ** 1.6
      const x = Math.cos(angle)
      const y = Math.sin(angle)
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(x * distance, y * distance)
      ctx.lineTo(x * (distance + length), y * (distance + length))
      ctx.stroke()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
