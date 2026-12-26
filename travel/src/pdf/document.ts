// PDF objects and offsets use single-byte strings. Text and URLs are hex-encoded.
const hex = (s: string) => Array.from(s, c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
const extras = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'
function latin(value: string) {
  let result = ''
  for (const c of value) {
    const n = c.codePointAt(0)!
    if (n >= 32 && n <= 126 || n >= 160 && n <= 255) result += c
    else if (n && extras.includes(c)) result += String.fromCharCode(extras.indexOf(c) + 128)
    else return
  }
  return result
}
const color = (rgb: string) => rgb.match(/../g)!.map(c => (parseInt(c, 16) / 255).toFixed(3)).join(' ')
const stream = (content: string, attrs = '') =>
  '<<' + attrs + ' /Length ' + content.length + '>>\nstream\n' + content + '\nendstream'
const ref = (id: number) => id + ' 0 R'

export function documentPdf(width: number, height: number) {
  const objects = [
    '<</Type /Catalog /Pages 2 0 R>>', '',
    '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>>',
    '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding>>',
  ]
  const pages: number[] = []
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const font = (size: number, bold: boolean) => (bold ? 'bold ' : '') + size + 'px Arial, sans-serif'
  function measure(value: string, size: number, bold = false) {
    ctx.font = font(size, bold)
    return ctx.measureText(value).width
  }

  function page() {
    const images: string[] = []
    const links: number[] = []
    const commands: string[] = []
    function fill(rgb: string, path: string) {
      commands.push(color(rgb) + ' rg ' + path + ' f')
    }
    function rect(x: number, y: number, w: number, h: number, rgb: string) {
      fill(rgb, [x, height - y - h, w, h, 're'].join(' '))
    }
    function line(x: number, y: number, endX: number, endY: number, rgb: string, weight = 1) {
      commands.push([color(rgb), 'RG', weight, 'w', x, height - y, 'm', endX, height - endY, 'l S'].join(' '))
    }
    function link(x: number, y: number, w: number, h: number, url: string) {
      const target = new URL(url)
      if (!['https:', 'http:'].includes(target.protocol)) return
      const box = [x, height - y - h, x + w, height - y].join(' ')
      const uri = hex(target.href.replace(/[^\x21-\x7e]/gu, c => encodeURIComponent(c)))
      links.push(objects.push('<</Type /Annot /Subtype /Link /Rect [' + box + '] /Border [0 0 0] /A <</S /URI /URI <' + uri + '>>>>>'))
    }

    function text(value: string, x: number, y: number, size: number, rgb: string, bold = false, max = width - x, background = 'FFFFFF') {
      const s = value.normalize().replace(/\s+/g, ' ').trim()
      if (!s) return
      const w = Math.ceil(measure(s, size, bold)) + 1
      const encoded = latin(s)
      if (encoded) {
        const scale = Math.min(100, Math.floor(max / w * 100))
        commands.push(['BT', color(rgb), 'rg', bold ? '/B' : '/R', size, 'Tf', scale, 'Tz', x, height - y, 'Td', '<' + hex(encoded) + '>', 'Tj ET'].join(' '))
        return
      }

      // Keep scripts outside WinAnsi legible without embedding an entire font.
      const h = Math.ceil(size * 1.6)
      const imageWidth = Math.min(w + 3, max)
      canvas.width = Math.ceil(imageWidth * 3)
      canvas.height = h * 3
      ctx.scale(3, 3)
      ctx.fillStyle = '#' + background
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.font = font(size, bold)
      ctx.fillStyle = '#' + rgb
      ctx.fillText(s, 1, size, imageWidth - 2)
      const jpeg = atob(canvas.toDataURL('image/jpeg', .92).split(',')[1])
      const id = objects.push(stream(jpeg, '/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Width ' + canvas.width + ' /Height ' + canvas.height))
      const name = '/I' + id
      images.push(name + ' ' + ref(id))
      const unicode = s.split('').map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')
      commands.push('/Span <</ActualText <FEFF' + unicode + '>>> BDC q ' +
        [imageWidth, 0, 0, h, x, height - y + size - h, 'cm', name, 'Do Q EMC'].join(' '))
    }
    function finish() {
      const content = objects.push(stream(commands.join('\n')))
      const resources = '<</Font <</R 3 0 R /B 4 0 R>> /XObject <<' + images.join(' ') + '>>>>'
      pages.push(objects.push('<</Type /Page /Parent 2 0 R /MediaBox [0 0 ' + width + ' ' + height +
        '] /Resources ' + resources + ' /Contents ' + ref(content) + ' /Annots [' + links.map(ref).join(' ') + ']>>'))
    }
    return { rect, text, line, link, finish }
  }

  function bytes() {
    objects[1] = '<</Type /Pages /Kids [' + pages.map(ref).join(' ') + '] /Count ' + pages.length + '>>'
    const offsets = ['0000000000 65535 f ']
    let output = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
    objects.forEach((s, i) => {
      offsets.push(String(output.length).padStart(10, '0') + ' 00000 n ')
      output += i + 1 + ' 0 obj\n' + s + '\nendobj\n'
    })
    const start = output.length
    output += 'xref\n0 ' + offsets.length + '\n' + offsets.join('\n') +
      '\ntrailer\n<</Size ' + offsets.length + ' /Root 1 0 R>>\nstartxref\n' + start + '\n%%EOF\n'
    return Uint8Array.from(output, c => c.charCodeAt(0))
  }
  return { measure, page, bytes }
}
