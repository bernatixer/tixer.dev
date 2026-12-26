import { execFileSync } from 'node:child_process'
import { resolveCname } from 'node:dns/promises'

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env
if (!account || !token) throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to deploy Trip.')

const project = 'trip-tixer-dev'
const domain = 'trip.tixer.dev'
const projects = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects`

async function request(path, method = 'GET', data) {
  const response = await fetch(projects + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(30_000),
  })
  if (method === 'GET' && response.status === 404) return null
  const json = await response.json()
  if (!response.ok || !json.success) {
    const reason = json.errors?.map(error => error.message).join(', ')
    throw new Error(`Cloudflare Pages ${path} (${response.status}) ${reason || response.statusText}`)
  }
  return json.result
}

const site = await request(`/${project}`) ?? await request('', 'POST', { name: project, production_branch: 'main' })
if (site.production_branch !== 'main') throw new Error(`Expected the production branch of ${project} to be main.`)

execFileSync('npx', ['--yes', 'wrangler@4.147.0', 'pages', 'deploy', 'dist', `--project-name=${project}`, '--branch=main'], {
  stdio: 'inherit',
})

const domains = `/${project}/domains`
const path = `${domains}/${domain}`
let custom = await request(path) ?? await request(domains, 'POST', { name: domain })
console.log(`Published https://${site.subdomain}/`)
if (custom.status === 'pending') {
  const targets = await resolveCname(domain).catch(error => {
    if (['ENODATA', 'ENOTFOUND'].includes(error.code)) return []
    throw error
  })
  if (targets.includes(site.subdomain)) {
    console.log(`DNS points to ${site.subdomain}. Retrying Cloudflare validation for ${domain}.`)
    custom = await request(path, 'PATCH')
  } else {
    console.log(`Point the CNAME for ${domain} to ${site.subdomain}.`)
  }
}
console.log(`https://${domain}/ is ${custom.status}`)
