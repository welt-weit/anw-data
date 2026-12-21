/** Joins the datasets into one row per country. Shared by the app and the briefing script. */
import type { Country } from './score'

export interface ContextRow {
	iso: string
	[key: string]: string | [number, number] | undefined
}

export interface Sources {
	countries: Country[]
	context: ContextRow[]
	/** Temperature trends from country averages. */
	temperature: (Pick<Country, 'iso'> & Partial<Country>)[]
	finance: { iso: string; climate: number; adaptation: number; mdb: number }[]
	water: (Pick<Country, 'iso'> & Partial<Country>)[]
	displacement: { iso: string; idps: number; abroad: number; hosted: number }[]
	events: { date: string; iso: string[] }[]
	outlook?: (Pick<Country, 'iso'> & Partial<Country>)[]
	funders?: Funder[]
	inform?: (Pick<Country, 'iso'> & Partial<Country>)[]
	conflict?: (Pick<Country, 'iso'> & Partial<Country>)[]
}

export interface Funder {
	iso: string
	/** Name and US$ million a year. */
	providers: [string, number][]
	sectors: [string, number][]
	/** Percent of the money by delivery channel. */
	channels: Record<string, number>
	/** Active in at least half of the region, next to absent here: name and share of the region. */
	absent: [string, number][]
	total: number
	/** US$ million a year from the donors whose total aid fell most in 2025. */
	cut_donors?: Record<string, number>
}

const byIso = <T extends { iso: string }>(rows: T[]) => new Map(rows.map((r) => [r.iso, r]))

export function mergeCountries(s: Sources): Country[] {
	const context = byIso(s.context)
	const temperature = byIso(s.temperature)
	const finance = byIso(s.finance)
	const water = byIso(s.water)
	const displacement = byIso(s.displacement)
	const outlook = byIso(s.outlook ?? [])
	const funders = byIso(s.funders ?? [])
	const inform = byIso(s.inform ?? [])
	const conflict = byIso(s.conflict ?? [])
	const events = new Map<string, number>()
	for (const e of s.events) {
		if (e.date >= '2021' && e.date < '2026') for (const i of e.iso) events.set(i, (events.get(i) ?? 0) + 1)
	}
	return s.countries.map((c) => {
		// context.json keeps each value with its year.
		const latest = Object.fromEntries(Object.entries(context.get(c.iso) ?? {}).flatMap(([k, v]) => (Array.isArray(v) ? [[k, v[0]]] : [])))
		const money = finance.get(c.iso)
		const moved = displacement.get(c.iso)
		return {
			...c,
			...latest,
			...temperature.get(c.iso),
			income: (context.get(c.iso)?.income as string | undefined) ?? null,
			...water.get(c.iso),
			...outlook.get(c.iso),
			...inform.get(c.iso),
			...conflict.get(c.iso),
			local_share: funders.has(c.iso) ? (funders.get(c.iso)!.channels.local_ngo ?? 0) : null,
			gridded: temperature.has(c.iso),
			events: s.events.length ? (events.get(c.iso) ?? 0) : null,
			climate_fin: money?.climate ?? null,
			mdb_fin: money?.mdb ?? null,
			adapt_fin: money?.adaptation ?? null,
			adapt_pc: money && c.pop ? (money.adaptation * 1e6) / c.pop : null,
			idps: moved?.idps ?? null,
			abroad: moved?.abroad ?? null,
			hosted: moved?.hosted ?? null,
			displaced_share: moved && c.pop ? (moved.idps + moved.abroad) / c.pop : null
		}
	})
}
