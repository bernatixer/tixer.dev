// Run with VITE_MOCK_GOALS=0 pnpm dev and node tests/interface-browser.mjs.
import assert from 'node:assert/strict'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM })
const weekStart = '2026-12-14'
const goal = { id: 'swim', weekStart, title: 'Swim', progress: 1, target: 3, recurring: false, order: 0 }
const milestones = [
  { id: 'part1', text: 'Part 1', completed: true },
  { id: 'part2', text: 'Part 2', completed: false },
]

try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, colorScheme: 'light' })
  await page.addInitScript(() => localStorage.setItem('theme', 'softLight'))
  const button = name => page.getByRole('button', { name, exact: true })
  let taskWrites = 0
  let goalWrites = 0
  let failGoals = true
  await page.route('**/__test/token*', route => route.fulfill({ json: { token: 'preview' } }))
  await page.route(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/api\//, route => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const fail = () => route.fulfill({ status: 503, json: {} })
    if (path === '/api/tasks' && request.method() === 'POST') {
      if (++taskWrites === 1) return fail()
      return route.fulfill({ json: { ...request.postDataJSON(), id: 'draft' } })
    }
    if (path === '/api/tasks' && request.method() === 'GET') {
      return route.fulfill({ json: [{
        id: 'walk', title: 'Go for a walk', priority: 'medium', columnId: 'todo', order: 0,
        tags: [], milestones: [], taskType: 'task', createdAt: new Date().toISOString(),
      }, {
        id: 'book', title: 'Read a book', priority: 'medium', columnId: 'todo', order: 1,
        tags: [], milestones, taskType: 'task', createdAt: new Date().toISOString(),
      }, {
        id: 'course', title: 'Course', priority: 'high', columnId: 'doing', order: 0,
        tags: [], milestones, taskType: 'task', createdAt: new Date().toISOString(),
      }] })
    }
    if (path === '/api/weekly-goals/swim' && request.method() === 'PUT') goalWrites++
    if (path === '/api/weekly-goals' && request.method() === 'GET') {
      return failGoals ? fail() : route.fulfill({ json: { weekStart, goals: [goal] } })
    }
    if (request.method() !== 'GET') return fail()
    return route.fulfill({ json: path === '/api/health' ? { commit: 'preview' } : [] })
  })

  await page.goto('http://localhost:3000/tests/todo.html')
  await button('Retry goals').waitFor()
  assert.equal(await page.locator('body').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(10, 10, 10)')
  assert.equal(await page.locator('.theme-toggle').count(), 0)
  assert.equal(await button('Add weekly goal').count(), 0)
  failGoals = false
  await button('Retry goals').click()
  const swim = button('Swim, 1 of 3')
  const draft = page.getByLabel('Goal title')
  await swim.waitFor()
  assert.equal(await button('Edit Swim').count(), 0)
  await swim.press('e')
  await draft.waitFor({ timeout: 2000 })
  await page.keyboard.press('Escape')
  assert(await swim.evaluate(node => document.activeElement === node))
  await swim.click({ button: 'right' })
  await draft.waitFor()
  await page.keyboard.press('Escape')

  const touch = await page.context().newCDPSession(page)
  const { x, y, width } = await swim.boundingBox()
  await page.mouse.move(x + 20, y + 20)
  await page.mouse.down()
  await page.mouse.move(x + width + 10, y + 20)
  await page.mouse.move(x + 20, y + 20)
  await page.mouse.up()
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 20, y: y + 20 }] })
  await draft.waitFor({ timeout: 2000 })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  assert.equal(await draft.inputValue(), 'Swim')
  await draft.tap()
  assert.equal(await draft.evaluate(input => getComputedStyle(input).outlineStyle), 'none')
  await page.keyboard.press('Tab')
  assert(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'))
  assert.equal(goalWrites, 0)
  await draft.fill('Evening swim')
  await button('Save').click()
  await page.getByRole('dialog').getByRole('alert').waitFor()
  assert.equal(await draft.inputValue(), 'Evening swim')
  await page.keyboard.press('Escape')
  await button('Swim, 1 of 3').waitFor()

  // A failed refetch cannot be relied on to undo an optimistic increment.
  failGoals = true
  await swim.tap()
  await button('Retry goals').waitFor()
  assert(await swim.isEnabled())
  assert.equal(goalWrites, 2)

  const card = page.locator('[data-task-id="walk"]')
  assert.equal(await page.locator('.section-todo .sidebar-section-title').innerText(), 'TO DO')
  const status = card.getByRole('button', { name: /^Status/ })
  const inset = async () => (await status.boundingBox()).x - (await card.boundingBox()).x
  await status.waitFor()
  const resting = await inset()
  assert(resting <= 14, 'the drag handle must not indent the status circle')
  await card.hover()
  assert.equal(await inset(), resting)

  const course = page.locator('[data-task-id="course"]')
  assert.equal(await course.locator('input[type="checkbox"]:visible').count(), 2)
  const checkedColors = await course.locator('.subtask-checkbox:checked').evaluate(box => [
    getComputedStyle(box).backgroundColor, getComputedStyle(box, '::after').color,
  ])
  assert.deepEqual(checkedColors, ['rgb(191, 255, 0)', 'rgb(10, 10, 10)'])
  assert.equal(await course.getByRole('button', { name: /^Remove milestone/ }).count(), 0)
  assert.equal(await course.locator('.task-title-row .progress-chip').textContent(), '1/2')
  await course.getByRole('button', { name: 'Status: In Progress' }).tap()
  await course.getByRole('button', { name: 'Blocked' }).waitFor()
  assert.equal(await course.getByText('Change status...').count(), 0)
  assert.equal(await course.getByRole('button', { name: 'To Do', exact: true }).count(), 1)
  await page.keyboard.press('Escape')
  await card.getByRole('button', { name: 'Show details' }).tap()
  const book = page.locator('[data-task-id="book"]')
  assert.equal(await book.getByRole('checkbox').count(), 0)
  await book.getByRole('button', { name: 'Show details' }).tap()
  await course.getByRole('button', { name: 'Show details' }).tap()
  assert.equal(await course.getByRole('button', { name: /^Remove milestone/ }).count(), 2)
  const layout = task => task.evaluate(el => {
    const rect = selector => el.querySelector(selector).getBoundingClientRect()
    const bounds = el.getBoundingClientRect()
    const next = el.querySelector('input[type="checkbox"]:not(:checked)')
    return {
      indent: next.getBoundingClientRect().left - bounds.left,
      highlight: getComputedStyle(next).borderColor,
      deleteInset: bounds.right - rect('.milestone-delete').right,
      order: ['.milestone-delete', '.tag-editor-trigger', '.due-date', '.task-description']
        .sort((a, b) => rect(a).top - rect(b).top || rect(a).left - rect(b).left),
    }
  })
  assert.deepEqual(await layout(book), await layout(course))
  await course.getByRole('button', { name: 'Hide details' }).tap()
  const addPosition = task => task.locator('.milestone-add').evaluate(row => {
    const list = row.parentElement.getBoundingClientRect()
    const box = row.getBoundingClientRect()
    return { x: box.x - list.x + parseFloat(getComputedStyle(row, '::before').left), y: box.y - list.y + box.height / 2 }
  })
  const checkbox = await book.locator('.subtask-checkbox').first().evaluate(input => {
    const list = input.closest('.active-milestones').getBoundingClientRect()
    const box = input.getBoundingClientRect()
    return { x: box.x - list.x, y: box.y - list.y + box.height / 2 }
  })
  assert.deepEqual(await addPosition(card), checkbox)
  assert.equal((await addPosition(book)).x, checkbox.x)
  assert.equal(await button('Edit title').count(), 0)
  await book.getByRole('button', { name: 'Rename Read a book' }).tap()
  await book.getByLabel('Task title').press('Escape')
  await book.getByRole('button', { name: 'Hide details' }).tap()
  await card.getByRole('button', { name: 'Priority: Medium' }).tap()
  await card.getByRole('button', { name: 'Urgent' }).waitFor()
  await page.keyboard.press('Escape')
  await card.getByRole('button', { name: 'Hide details' }).tap()

  await page.locator('.btn-new-task').click()
  const title = page.getByLabel('Task title')
  await title.fill('Schedule a swim')
  await button('Set due date').press('Enter')
  const calendar = page.locator('.due-date-popover')
  const box = await calendar.boundingBox()
  assert(box.x >= 0 && box.x + box.width <= 360)
  await page.keyboard.press('Escape')
  await calendar.waitFor({ state: 'hidden' })
  assert(await button('Set due date').evaluate(button => button === document.activeElement))
  await title.press('Enter')
  await page.getByRole('dialog').getByRole('alert').waitFor()
  assert.equal(taskWrites, 1)
  assert.equal(await title.inputValue(), 'Schedule a swim')
  await button('Create').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(taskWrites, 2)
  console.log('Task and goal retries, rollback, milestones, task menus, mobile calendar and keyboard controls passed.')
} finally {
  await browser.close()
}
