// Builds every published project into _site/<name>/ with an index page, for GitHub Pages.
// A project is published when its package.json has a "publish" field: {"title", "description"}.
// Usage: node scripts/build-site.mjs [--build-only] [--out _site]
//   default      runs each project's `verify` (typecheck, tests, build), so a broken project is never published
//   --build-only runs `build` only
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const buildOnly = args.includes('--build-only')
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : '_site'
const root = new URL('..', import.meta.url).pathname
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const projects = readdirSync(join(root, 'projects'), { withFileTypes: true })
	.filter((d) => d.isDirectory() && existsSync(join(root, 'projects', d.name, 'package.json')))
	.map((d) => ({ dir: d.name, pkg: JSON.parse(readFileSync(join(root, 'projects', d.name, 'package.json'), 'utf8')) }))
	.filter((p) => p.pkg.publish)

if (projects.length === 0) throw new Error('No project has a "publish" field in its package.json.')

rmSync(join(root, out), { recursive: true, force: true })
mkdirSync(join(root, out), { recursive: true })

for (const { dir, pkg } of projects) {
	if (!/^[a-z0-9-]+$/.test(dir)) throw new Error(`Project folder "${dir}" must be lower-case letters, digits and dashes: it becomes part of the URL.`)
	const script = buildOnly ? 'build' : 'verify'
	if (!pkg.scripts?.[script]) throw new Error(`${dir}: package.json has no "${script}" script.`)
	console.log(`\n== ${dir}: yarn ${script}`)
	if (spawnSync('yarn', ['workspace', pkg.name, script], { cwd: root, stdio: 'inherit' }).status) throw new Error(`${dir}: ${script} failed, nothing is published.`)
	const dist = join(root, 'projects', dir, 'dist')
	if (!existsSync(join(dist, 'index.html'))) throw new Error(`${dir}: the build wrote no dist/index.html.`)
	cpSync(dist, join(root, out, dir), { recursive: true })
}

const items = projects
	.map(({ dir, pkg }) => `<li><a href="${dir}/">${escape(pkg.publish.title ?? dir)}</a><p>${escape(pkg.publish.description ?? '')}</p></li>`)
	.join('\n')
writeFileSync(
	join(root, out, 'index.html'),
	`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Data · Action Network Worldwide</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem}li{margin:0 0 1.5rem;list-style:none}ul{padding:0}a{font-weight:600}p{margin:.25rem 0 0;color:#555}@media(prefers-color-scheme:dark){body{background:#111;color:#eee}p{color:#aaa}a{color:#7cb4ff}}</style>
</head><body><h1>Data</h1><p>Open data projects by Action Network Worldwide. Each page lists its sources and licences.</p><ul>
${items}
</ul></body></html>
`
)
writeFileSync(join(root, out, '.nojekyll'), '')
if (process.env.PAGES_CNAME) writeFileSync(join(root, out, 'CNAME'), `${process.env.PAGES_CNAME}\n`)
console.log(`\nBuilt ${projects.length} project(s) into ${out}/: ${projects.map((p) => p.dir).join(', ')}`)
