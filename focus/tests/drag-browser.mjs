import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.FOCUS_PREVIEW_URL || 'http://localhost:3000'
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname))
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM })

function task(id, columnId, order, count = 0) {
  return {
    id, title: id, columnId, order, tags: [], priority: 'medium', taskType: 'task', createdAt: new Date().toISOString(),
    milestones: Array.from({ length: count }, (_, i) => ({ id: String(i), text: 'Part ' + i, completed: i === 0 })),
  }
}

try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  let tasks = [task('long', 'doing', 1, 5), task('short', 'doing', 2), task('first', 'inbox', 1), task('last', 'inbox', 2)]
  const writes = []
  await page.route('**/__test/token*', route => route.fulfill({ json: { token: 'preview' } }))
  await page.route(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/api\//, route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/tasks') return route.fulfill({ json: tasks })
    if (path.startsWith('/api/tasks/') && request.method() === 'PUT') {
      const updated = request.postDataJSON()
      writes.push(updated)
      tasks = tasks.map(t => t.id === updated.id ? updated : t)
      return route.fulfill({ json: updated })
    }
    return route.fulfill({ json: path === '/api/weekly-goals' ? { goals: [] } : [] })
  })
  await page.goto(base + '/tests/todo.html')
  const card = id => page.locator('.todo-board-v2 [data-task-id="' + id + '"]')
  const long = card('long')
  await long.waitFor()
  await page.evaluate(() => document.fonts.ready)
  const shortHeight = (await card('short').boundingBox()).height
  await long.getByRole('button', { name: 'Show details' }).click()
  assert.equal((await card('short').boundingBox()).height, shortHeight)
  assert((await long.boundingBox()).height > shortHeight)
  const rows = long.locator('.milestone-item')
  const visibleDeletes = () => long.locator('.milestone-delete').evaluateAll(nodes =>
    nodes.filter(n => Number(getComputedStyle(n).opacity) > 0).length)
  assert.equal(await visibleDeletes(), 0)
  await rows.first().hover()
  await long.locator('.milestone-delete').first().evaluate(node => Promise.all(node.getAnimations().map(a => a.finished)))
  assert.equal(await visibleDeletes(), 1)

  const overlay = page.locator('.drag-overlay-card .task-card')
  const start = async () => {
    const handle = await long.locator('.drag-handle').boundingBox()
    await page.mouse.move(handle.x + 10, handle.y + 10)
    await page.mouse.down()
    await page.mouse.move(handle.x + 20, handle.y + 10)
    await overlay.waitFor()
    assert.equal((await overlay.boundingBox()).height, (await long.boundingBox()).height)
  }
  await start()
  await card('short').hover({ force: true })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await overlay.waitFor({ state: 'detached' })
  assert.equal(writes.length, 0)

  const last = await card('last').boundingBox()
  await start()
  await page.mouse.move(last.x + 25, last.y + 6, { steps: 10 })
  await card('last').and(page.locator('.drop-before')).waitFor()
  assert.equal(await page.locator('.section-doing .task-card').count(), 2)
  assert.equal(writes.length, 0)
  await page.mouse.up()
  await overlay.waitFor({ state: 'detached' })
  assert.deepEqual(writes.map(t => [t.id, t.columnId, t.order]), [['long', 'inbox', 1.5]])
  await page.reload()
  await page.locator('.section-inbox [data-task-id="long"]').waitFor()
  assert.deepEqual(await page.locator('.section-inbox .task-title').allInnerTexts(), ['first', 'long', 'last'])
  console.log('Card heights, milestone actions, drag preview, cancellation and saved order passed.')
} finally {
  await browser.close()
}
