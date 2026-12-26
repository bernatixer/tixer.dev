import { execFileSync } from 'node:child_process'

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env
if (!account || !token) throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to deploy Trip.')

const project = 'trip-tixer-dev'
const domain = 'trip.tixer.dev'
const projects = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects`

async function request(path, data) {
  const response = await fetch(projects + path, {
    method: data ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(30_000),
  })
  if (!data && response.status === 404) return null
  const json = await response.json()
  if (!response.ok || !json.success) {
    const reason = json.errors?.map(error => error.message).join(', ')
    throw new Error(`Cloudflare Pages ${path} (${response.status}) ${reason || response.statusText}`)
  }
  return json.result
}

const site = await request(`/${project}`) ?? await request('', { name: project, production_branch: 'main' })
if (site.production_branch !== 'main') throw new Error(`Expected the production branch of ${project} to be main.`)

execFileSync('npx', ['--yes', 'wrangler@4.147.0', 'pages', 'deploy', 'dist', `--project-name=${project}`, '--branch=main'], {
  stdio: 'inherit',
})

const domains = `/${project}/domains`
const custom = await request(`${domains}/${domain}`) ?? await request(domains, { name: domain })
console.log(`Published https://${site.subdomain}/`)
console.log(`https://${domain}/ is ${custom.status}`)
if (custom.status !== 'active') console.log(`Check the CNAME for ${domain} points to ${site.subdomain}.`)
