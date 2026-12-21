/**
 * Writes a short briefing per country with Claude, from the dashboard's own figures.
 * `yarn data:briefings [--dry-run] [--limit=N] [--only=KEN,NER]`
 *
 * Only countries whose figures changed are written again. A text is kept only if every number in
 * it appears in the figures it was given. GDACS events are left out: no stated reuse licence.
 */
import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { type Exposed, exposedAndUnderfunded } from '../web/src/exposed.ts'
import { mergeCountries } from '../web/src/merge.ts'
import { DEFAULT_WEIGHTS, type Scored, scoreCountries, usd } from '../web/src/score.ts'

const MODEL = 'claude-opus-5-5'
const DATA = new URL('../data/', import.meta.url)
const OUT = new URL('briefings.json', DATA)

const SYSTEM = `You write short country briefings for a public dashboard about climate exposure and funding, read by civil society organizations.

Write one paragraph of 60 to 90 words in plain English: what drives this country's position, what is changing, and where money is thin. Use only the figures given. Copy numbers exactly as written; do not calculate, round, compare with other countries beyond the figures, or add facts from your own knowledge. The record-heat figure is a probability, so say "chance". No headings, lists or advice.`

const read = <T>(file: string): T[] => JSON.parse(readFileSync(new URL(file, DATA), 'utf8')).rows

const amount = (usd: number) => (usd >= 1e9 ? `US$ ${(usd / 1e9).toFixed(1)} billion` : `US$ ${Math.round(usd / 1e6)} million`)
const people = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : `${Math.round(n / 1000)} thousand`)

function facts(c: Scored, of: number, group: Exposed): string {
	return [
		`Country: ${c.name} (${c.region})`,
		`Rank ${c.rank} of ${of} for climate exposure with the default weights`,
		`Warming: ${c.t_slope.toFixed(2)} °C per decade measured 1981-2025; climate models project ${c.warm_2050?.toFixed(1) ?? 'n/a'} °C more by around 2050 than in 1995-2014 (middle scenario)`,
		c.plan_cov == null ? null : `2026 humanitarian plan funded so far: ${Math.round(c.plan_cov * 100)}%`,
		c.climate_fin == null ? null : `Climate finance committed per year, 2020-2024: ${amount(c.climate_fin * 1e6)}, of which development banks ${Math.round(((c.mdb_fin ?? 0) / c.climate_fin) * 100)}%`,
		c.adapt_fin == null ? null : `Adaptation finance received a year: ${usd(c.adapt_fin)}`,
		group.rows.some((r) => r.iso === c.iso) ? `It is among the ${group.rows.length} most exposed low and lower-middle income countries, where the middle amount of adaptation money per person a year is US$ ${group.median.toFixed(group.median < 10 ? 1 : 0)}` : null,
		c.adapt_pc == null ? null : `Adaptation finance per person per year: US$ ${c.adapt_pc.toFixed(c.adapt_pc < 10 ? 1 : 0)}`,
		c.water_stress_aq_label ? `Water stress: ${c.water_stress_aq_label.toLowerCase()}` : null,
		c.hot_days_2050 == null ? null : `Days over 35 °C a year: ${Math.round(c.hot_days_now!)} in 1995-2014, ${Math.round(c.hot_days_2050)} around 2050 (climate models, middle scenario)`,
		c.local_share == null ? null : `Adaptation money delivered through local NGOs: ${c.local_share.toFixed(1)}%`,
		c.drought_risk_label ? `Drought risk: ${c.drought_risk_label.toLowerCase()}` : null,
		c.flood_risk_label ? `River flood risk: ${c.flood_risk_label.toLowerCase()}` : null,
		c.idps && c.idps >= 1000 ? `Displaced inside the country: ${people(c.idps)}` : null,
		c.abroad && c.abroad >= 1000 ? `Refugees and asylum seekers who fled abroad: ${people(c.abroad)}` : null,
		c.hosted && c.hosted >= 1000 ? `Refugees and asylum seekers hosted: ${people(c.hosted)}` : null,
		c.undernourish == null ? null : `Undernourished: ${Math.round(c.undernourish as number)}% of people`
	]
		.filter(Boolean)
		.join('\n')
}

const numbers = (text: string) => text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []
const unsupported = (text: string, given: string) => {
	const known = new Set(numbers(given))
	return numbers(text).filter((n) => !known.has(n))
}
const hash = (given: string) => createHash('sha256').update(`${SYSTEM}\n${given}`).digest('hex').slice(0, 16)

const flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]

async function main() {
	const merged = mergeCountries({
		countries: read('countries.json'),
		context: read('context.json'),
		temperature: read('temperature.json'),
		finance: read('climate_finance.json'),
		water: read('water.json'),
		displacement: read('displacement.json'),
		outlook: read('outlook.json'),
		events: [],
		funders: read('funders.json')
	})
	const scored = scoreCountries(merged, DEFAULT_WEIGHTS)
	const group = exposedAndUnderfunded(scored)
	const given = new Map(scored.map((c) => [c.iso, facts(c, scored.length, group)]))

	// Texts whose figures no longer hold are dropped, even when nothing new can be written now.
	const old: { iso: string; text: string; hash: string }[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).rows : []
	const kept = new Map(old.filter((r) => given.has(r.iso) && r.hash === hash(given.get(r.iso)!)).map((r) => [r.iso, r]))
	const only = flag('only')?.split(',')
	const todo = [...given.keys()].filter((iso) => !kept.has(iso) && (!only || only.includes(iso))).slice(0, Number(flag('limit') ?? given.size))

	const save = () => {
		const rows = [...kept.values()].sort((a, b) => a.iso.localeCompare(b.iso))
		writeFileSync(OUT, JSON.stringify({ rows, meta: [{ source: "Written by Claude from this project's data; every number checked against it", script: 'pipeline/briefings.ts' }] }))
		console.log(`briefings.json: ${rows.length} of ${given.size} countries`)
	}
	if (process.argv.includes('--dry-run')) {
		console.log(`${todo.length} to write. System prompt:\n${SYSTEM}\n\n${todo.map((iso) => `[${iso}]\n${given.get(iso)}`).join('\n\n')}`)
		return
	}
	const keep = (iso: string, text: string) => {
		const invented = unsupported(text, given.get(iso)!)
		if (invented.length) console.log(iso, 'rejected, numbers not in the data:', invented.join(', '))
		else kept.set(iso, { iso, text, hash: hash(given.get(iso)!) })
	}
	// `--import=file.json` takes texts written elsewhere, {"ISO": "text"}, through the same check.
	const file = flag('import')
	if (file) {
		for (const [iso, text] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>)) if (given.has(iso)) keep(iso, text)
		save()
		return
	}
	const signedIn = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || existsSync(`${homedir()}/.config/anthropic`)
	if (!todo.length || !signedIn) {
		if (todo.length) console.log(`${todo.length} briefings not written: no Anthropic credentials (ant auth login, or set ANTHROPIC_API_KEY).`)
		if (kept.size || old.length) save()
		return
	}

	const client = new Anthropic()
	// A batch costs half as much, and nothing is waiting on these.
	const batch = await client.messages.batches.create({
		requests: todo.map((iso) => ({
			custom_id: iso,
			params: { model: MODEL, max_tokens: 4000, output_config: { effort: 'low' }, system: SYSTEM, messages: [{ role: 'user', content: given.get(iso)! }] }
		}))
	})
	console.log(`batch ${batch.id}: ${todo.length} briefings`)
	while ((await client.messages.batches.retrieve(batch.id)).processing_status !== 'ended') {
		await new Promise((resolve) => setTimeout(resolve, 30_000))
	}
	for await (const { custom_id: iso, result } of await client.messages.batches.results(batch.id)) {
		if (result.type !== 'succeeded' || result.message.stop_reason !== 'end_turn') {
			console.log(iso, 'not written:', result.type === 'succeeded' ? result.message.stop_reason : result.type)
			continue
		}
		const text = result.message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim()
		keep(iso, text)
	}
	save()
}

await main()
