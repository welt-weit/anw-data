/**
 * Who is exposed and gets little. Climate picks the countries: the most exposed third of the World
 * Bank's low and lower-middle income countries. They are then ordered by the adaptation money they
 * get per person, least first. Nothing is modelled, so every row can be checked by hand.
 */
import type { Scored } from './score.ts'

const POORER = new Set(['LIC', 'LMC'])

export interface Exposed {
	/** Least money per person first. */
	rows: Scored[]
	/** The middle amount per person in the group, US$ a year. */
	median: number
	/** How many poorer countries the third was taken from. */
	of: number
}

/** `scored` must be in order of exposure, as scoreCountries returns it. */
export function exposedAndUnderfunded(scored: Scored[]): Exposed {
	const poorer = scored.filter((c) => POORER.has(c.income ?? '') && c.adapt_pc != null)
	const rows = poorer.slice(0, Math.ceil(poorer.length / 3)).sort((a, b) => a.adapt_pc! - b.adapt_pc!)
	const half = Math.floor(rows.length / 2)
	const median = rows.length === 0 ? 0 : rows.length % 2 ? rows[half]!.adapt_pc! : (rows[half - 1]!.adapt_pc! + rows[half]!.adapt_pc!) / 2
	return { rows, median, of: poorer.length }
}

export const MONEY_BANDS = [
	{ below: 0.5, label: 'less than half the group’s middle', color: '#b91c1c' },
	{ below: 1, label: 'below the middle', color: '#f97316' },
	{ below: Number.POSITIVE_INFINITY, label: 'above the middle', color: '#2563eb' }
]

export const moneyBand = (perPerson: number, median: number) => MONEY_BANDS.find((b) => perPerson / median < b.below)!

/** Three-year mean of a country's commitments ending `year`; the series starts in 2000. */
export function meanEnding(series: number[] | undefined, year: number) {
	const end = year - 2000 + 1
	return series && series.length >= end ? series.slice(end - 3, end).reduce((s, v) => s + v, 0) / 3 : null
}
