import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM })

async function verifyPlans(viewport) {
  const suffix = randomUUID().slice(0, 8)
  const firstTitle = `Weekend in Lisbon ${suffix}`
  const secondTitle = `Try the ramen place ${suffix}`
  const person = `Marta ${suffix}`
  const page = await browser.newPage({ viewport, isMobile: viewport.width < 400, hasTouch: viewport.width < 400 })
  const drawer = page.getByRole('dialog', { name: 'Plans', exact: true })
  const openPlans = page.getByRole('button', { name: 'Plans', exact: true })
  const timeline = drawer.getByRole('region', { name: 'Timeline' })
  const someday = drawer.getByRole('region', { name: 'Someday' })
  const editor = page.getByRole('dialog', { name: /^(Add|Edit) plan$/ })
  const add = drawer.getByRole('button', { name: 'Add plan', exact: true })

  await page.goto('http://localhost:3000/')
  await page.getByText('Local preview · disposable data · production account disconnected').waitFor()
  await page.evaluate(async () => {
    const { setTokenProvider } = await import('/src/api/client.ts')
    setTokenProvider(null)
  })
  await openPlans.waitFor({ timeout: 3000 })
  await openPlans.click()
  await add.click({ timeout: 4000 })
  await page.keyboard.press('Escape')
  await editor.waitFor({ state: 'hidden' })
  assert.equal(await add.evaluate(button => button === document.activeElement), true)
  await add.click()
  await editor.getByRole('textbox', { name: 'Plan', exact: true }).fill(firstTitle)
  await editor.getByRole('textbox', { name: /^When/ }).fill('April or May 2027')
  await editor.getByRole('textbox', { name: 'New person' }).fill(person)
  await editor.getByRole('button', { name: 'Add person' }).click()

  await page.context().setOffline(true)
  await page.waitForFunction(() => !navigator.onLine)
  await editor.getByRole('button', { name: 'Save plan' }).click()
  await editor.getByRole('alert').getByText('Couldn’t save the plan. Try again.').waitFor()
  assert.equal(await editor.getByRole('textbox', { name: 'Plan', exact: true }).inputValue(), firstTitle)
  assert.equal(await editor.getByRole('checkbox', { name: person }).isChecked(), true)
  await page.context().setOffline(false)
  await editor.getByRole('button', { name: 'Save plan' }).click()
  const timedPlan = timeline.getByRole('button', { name: new RegExp(`April or May 2027.*${firstTitle}.*${person}`) })
  await timedPlan.waitFor()

  await page.reload()
  await openPlans.click()
  await timedPlan.waitFor()
  await add.click()
  await editor.getByRole('textbox', { name: 'Plan', exact: true }).fill(secondTitle)
  await editor.getByRole('checkbox', { name: person }).check()
  await editor.getByRole('button', { name: 'Save plan' }).click()
  await someday.getByRole('button', { name: new RegExp(`${secondTitle}.*${person}`) }).waitFor()
  await timedPlan.click()
  await editor.getByRole('button', { name: 'Archive', exact: true }).click()
  await timedPlan.waitFor({ state: 'hidden' })
  await drawer.getByRole('button', { name: /^Archive/ }).click()
  const restore = drawer.getByRole('button', { name: new RegExp(`${firstTitle}.*Restore plan`) })
  const back = drawer.getByRole('button', { name: 'Back to plans' })
  await restore.focus()
  await page.keyboard.press('Enter')
  await restore.waitFor({ state: 'hidden' })
  assert.equal(await back.evaluate(button => button === document.activeElement), true)
  await back.click()
  await timedPlan.waitFor()
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'hidden' })
  assert.equal(await openPlans.evaluate(button => button === document.activeElement), true)

  await openPlans.click()
  await drawer.waitFor()
  await drawer.evaluate(async element => {
    await Promise.all(element.getAnimations().map(animation => animation.finished))
  })
  const bounds = await drawer.boundingBox()
  const width = Math.min(444, viewport.width)
  assert.equal(bounds.x, viewport.width - width)
  assert.equal(bounds.width, width)
  const listBounds = await drawer.locator('.plans-drawer__list').boundingBox()
  const footerBounds = await drawer.locator('.plans-drawer__footer').boundingBox()
  assert.equal(listBounds.y + listBounds.height, footerBounds.y)
  assert.equal(await add.isVisible(), true)
  await page.close()
}

try {
  await verifyPlans({ width: 1440, height: 900 })
  await verifyPlans({ width: 375, height: 640 })
  console.log('PASS: Plans save through the local API, recover from an offline save, reuse names after reload, and restore with keyboard at desktop and phone widths.')
} finally {
  await browser.close()
}
