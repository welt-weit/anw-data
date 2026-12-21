/** Where the pressure grows: published projections turned into one 0 to 1 score on fixed scales. */
import type { Country } from './score'

export const PERIODS = [2030, 2035, 2040, 2045, 2050, 2055, 2060, 2065, 2070, 2075, 2080] as const
export type Period = (typeof PERIODS)[number]
type PopulationYear = Extract<Period, 2030 | 2035 | 2040 | 2045 | 2050>
export interface Outlook {
	period: Period
	high: boolean
}

/** `now` is 1995-2014 in the models. Water stress has no model baseline of its own. */
export type Projections = Record<`${'hot_days' | 'humid_days' | 'dry_days' | 'rain' | 'water'}_${Period}${'' | '_high'}` | 'hot_days_now' | 'humid_days_now' | 'dry_days_now' | 'rain_now' | `pop_${PopulationYear}`, number>

export function projected(c: Country, name: 'hot_days' | 'humid_days' | 'dry_days' | 'rain' | 'water', { period, high }: Outlook): number | null {
	return c[`${name}_${period}${high ? '_high' : ''}`] ?? null
}

/** The World Bank's population projections end in 2050, so 2080 keeps the 2050 figure. */
export function growth(c: Country, { period }: Outlook): number | null {
	const then = c[`pop_${Math.min(period, 2050) as PopulationYear}`]
	return c.pop_2026 && then ? then / c.pop_2026 - 1 : null
}

const change = (then: number | null, now: number | undefined) => (then == null || now == null ? null : then - now)
export const moreHotDays = (c: Country, o: Outlook) => change(projected(c, 'hot_days', o), c.hot_days_now)
export const moreHumidDays = (c: Country, o: Outlook) => change(projected(c, 'humid_days', o), c.humid_days_now)
/** Dry heat and humid heat both harm; the larger rise counts, so neither Niger nor Bangladesh is missed. */
export function moreHeat(c: Country, o: Outlook) {
	const found = [moreHotDays(c, o), moreHumidDays(c, o)].filter((v): v is number => v != null)
	return found.length ? Math.max(...found) : null
}
export const moreDryDays = (c: Country, o: Outlook) => change(projected(c, 'dry_days', o), c.dry_days_now)
/** Change in the heaviest five days of rain, as a share of today's. */
export function moreRain(c: Country, o: Outlook) {
	const then = projected(c, 'rain', o)
	return then == null || !c.rain_now ? null : then / c.rain_now - 1
}

/** INFORM's risk in 2050, the only year it projects. */
export const informRisk = (c: Country, high: boolean) => (high ? c.inform_2050_high : c.inform_2050) ?? null

/** The countries both rankings put in their first `n`. */
export function bothTop(rows: Country[], outlook: Outlook, n = 10) {
	const top = (value: (c: Country) => number | null) =>
		rows
			.filter((c) => value(c) != null)
			.sort((a, b) => value(b)! - value(a)!)
			.slice(0, n)
			.map((c) => c.iso)
	const theirs = new Set(top((c) => informRisk(c, outlook.high)))
	return new Set(top((c) => worsening(c, outlook)?.score ?? null).filter((iso) => theirs.has(iso)))
}

/** `full` is the value that counts as 1. A fall counts as 0, not as a credit. */
export const PRESSURES: { label: string; full: number; value: (c: Country, o: Outlook) => number | null }[] = [
	{ label: 'more dangerous heat', full: 60, value: moreHeat },
	{ label: 'longer dry spells', full: 20, value: moreDryDays },
	{ label: 'heavier downpours', full: 0.3, value: moreRain },
	{ label: 'water stress', full: 5, value: (c, o) => projected(c, 'water', o) },
	{ label: 'more people', full: 1, value: growth }
]

/** The mean of the pressures that have figures, and the largest of them. Null with fewer than three. */
export function worsening(c: Country, o: Outlook, without?: string) {
	const parts = PRESSURES.filter((p) => p.label !== without).flatMap((p) => {
		const value = p.value(c, o)
		return value == null ? [] : [{ label: p.label, score: Math.min(1, Math.max(0, value / p.full)) }]
	})
	if (parts.length < 3) return null
	const score = parts.reduce((sum, p) => sum + p.score, 0) / parts.length
	return { score, parts, main: parts.reduce((a, b) => (b.score > a.score ? b : a)).label }
}

/** The same draws on every visit, so a figure does not change on reload. */
function random(seed: number) {
	return () => (seed = (seed * 48271) % 2147483647) / 2147483647
}

/**
 * How often each country is in the first `n` when the pressures are weighted at random: 1 means the
 * place does not depend on our choice of weights at all, 0.5 that it is a coin toss.
 */
export function topShare(rows: Country[], outlook: Outlook, n = 10, draws = 1000) {
	const found = rows.flatMap((c) => {
		const w = worsening(c, outlook)
		return w ? [{ iso: c.iso, parts: w.parts }] : []
	})
	const next = random(1)
	const counts = new Map(found.map((c) => [c.iso, 0]))
	for (let draw = 0; draw < draws; draw++) {
		const weights = new Map(PRESSURES.map((p) => [p.label, next()]))
		found
			.map((c) => ({ iso: c.iso, score: c.parts.reduce((sum, p) => sum + p.score * weights.get(p.label)!, 0) / c.parts.reduce((sum, p) => sum + weights.get(p.label)!, 0) }))
			.sort((a, b) => b.score - a.score)
			.slice(0, n)
			.forEach((c) => counts.set(c.iso, counts.get(c.iso)! + 1))
	}
	return new Map([...counts].map(([iso, count]) => [iso, count / draws]))
}
/** A monthly chance as text: the model never means certainly none or certainly some. */
export const chanceText = (p: number) => (p < 0.01 ? 'under 1%' : p > 0.99 ? 'over 99%' : `${Math.round(p * 100)}%`)
