/**
 * Hotspots and who funds them, year by year.
 *
 * Ahead (2030-2080): a country is a hotspot when its pressure (the mean of the five pressures in
 * `worse.ts`, on fixed scales) reaches the bar. Money is held at what it was in 2020-24: this is not a
 * forecast of funding, it shows how the pressure grows against money that does not.
 *
 * Back (2012-2024): there is no pressure score for past years, so the group is the most exposed poorer
 * countries (fixed by their climate exposure) and the money is what they got in that year, as a
 * three-year mean, per person living there today. The glow is measured warming, not the pressure score.
 */
import type { SeriesPoint } from './data'
import { meanEnding } from './exposed'
import type { Scored } from './score'
import { growth, type Outlook, PERIODS, worsening } from './worse'

/** Pressure, 0 to 1, from which a country counts as a hotspot unless the bar is moved. */
export const HOTSPOT = 0.45
export const BAR_MIN = 0.3
export const BAR_MAX = 0.7

/** Every year the slider can stop at: each year from 2012, then every fifth from 2030. Funders reported the adaptation marker from 2010, and a year needs the three before it. */
export const PAST_YEARS = Array.from({ length: 13 }, (_, i) => 2012 + i)
export const WHEN: number[] = [...PAST_YEARS, ...PERIODS]
export const isPast = (when: number) => when < PERIODS[0]

export type SpotKind = 'under' | 'less' | 'ok' | 'rich' | 'nodata' | 'calm'

/** `under` and `less` are set against the middle money per person of the most exposed poorer countries. */
export const SPOTS: Record<SpotKind, { label: string; color: string }> = {
	under: { label: 'hotspot, under half the middle money', color: '#b91c1c' },
	less: { label: 'hotspot, below the middle', color: '#f97316' },
	ok: { label: 'hotspot, above the middle', color: '#2563eb' },
	rich: { label: 'hotspot, high income (not compared)', color: '#a1a1aa' },
	nodata: { label: 'hotspot, no aid figures', color: '#a1a1aa' },
	calm: { label: 'not a hotspot (darker nearer the bar)', color: '#94a3b8' }
}
/** The same colours when looking back: the group is the most exposed poorer countries, not a pressure score. */
export const PAST_SPOTS: Record<SpotKind, string> = {
	under: 'most exposed, under half the middle money',
	less: 'most exposed, below the middle',
	ok: 'most exposed, above the middle',
	rich: '',
	nodata: 'most exposed, no aid figure that year',
	calm: 'not in the group'
}

export interface Spot {
	kind: SpotKind
	/** 0 to 1, or null where too few pressures have a figure. */
	pressure: number | null
}

export function spot(c: Scored, outlook: Outlook, median: number, bar = HOTSPOT): Spot {
	const pressure = worsening(c, outlook)?.score ?? null
	if (pressure == null || pressure < bar) return { kind: 'calm', pressure }
	if (c.income === 'HIC') return { kind: 'rich', pressure }
	if (c.adapt_pc == null) return { kind: 'nodata', pressure }
	return { kind: c.adapt_pc < median / 2 ? 'under' : c.adapt_pc < median ? 'less' : 'ok', pressure }
}

export interface YearStats {
	period: number
	hotspots: number
	/** Hotspots getting under half the middle money, and the people living in them (millions). */
	under: number
	people: number
}

/** One row per period, with money held where it is. */
export function yearStats(scored: Scored[], high: boolean, median: number, bar = HOTSPOT): YearStats[] {
	return PERIODS.map((period) => {
		const outlook = { period, high }
		let hotspots = 0
		let under = 0
		let people = 0
		for (const c of scored) {
			const { kind } = spot(c, outlook, median, bar)
			if (kind === 'calm') continue
			hotspots++
			if (kind !== 'under') continue
			under++
			people += ((c.pop_2026 ?? 0) * (1 + (growth(c, outlook) ?? 0))) / 1e6
		}
		return { period, hotspots, under, people }
	})
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Measured warming: the mean of the three years ending `year`, against 1995-2014. Null without a baseline. */
export function warmedBy(points: SeriesPoint[] | undefined, year: number): number | null {
	const measured = points?.filter((p) => p.kind === 'obs') ?? []
	const base = measured.filter((p) => p.year >= 1995 && p.year <= 2014)
	const recent = measured.filter((p) => p.year > year - 3 && p.year <= year)
	return base.length < 15 || recent.length < 3 ? null : mean(recent.map((p) => p.t)) - mean(base.map((p) => p.t))
}

export interface PastRow {
	c: Scored
	/** US$ per person a year, three-year mean ending that year, per person living there today. */
	perHead: number | null
	warm: number | null
	kind: SpotKind
}

export interface PastYear {
	year: number
	rows: PastRow[]
	/** The middle money per person that year across the group. */
	median: number
	under: number
}

const middle = (values: number[]) => {
	const sorted = [...values].sort((a, b) => a - b)
	const mid = sorted.length >> 1
	return sorted.length === 0 ? 0 : sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** The group is `exposed.rows`: how each did in `year`, against the middle of the group that year. */
export function pastYear(group: Scored[], history: Map<string, number[]>, series: Map<string, SeriesPoint[]>, year: number): PastYear {
	const found = group.map((c) => {
		const money = meanEnding(history.get(c.iso), year)
		return { c, perHead: money == null || !c.pop_2026 ? null : (money * 1e6) / c.pop_2026, warm: warmedBy(series.get(c.iso), year) }
	})
	const median = middle(found.flatMap((r) => (r.perHead == null ? [] : [r.perHead])))
	const rows = found.map((r) => ({ ...r, kind: (r.perHead == null ? 'nodata' : r.perHead < median / 2 ? 'under' : r.perHead < median ? 'less' : 'ok') as SpotKind }))
	return { year, rows, median, under: rows.filter((r) => r.kind === 'under').length }
}
