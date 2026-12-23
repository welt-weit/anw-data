import { describe, expect, it } from 'vitest'
import type { SeriesPoint } from './data'
import { HOTSPOT, pastYear, spot, warmedBy, WHEN, yearStats } from './hotspots'
import type { Scored } from './score'
import { PERIODS } from './worse'

/** `heat` is the added days over 35°C in every period; dry spells and rain rise in step, so 60 is full pressure and 0 none. */
const country = (iso: string, heat: number, over: Partial<Scored> = {}) => {
	const row: Record<string, unknown> = { iso, name: iso, income: 'LMC', adapt_pc: 10, pop_2026: 1e6, hot_days_now: 0, dry_days_now: 0, rain_now: 1, ...over }
	for (const p of PERIODS) {
		row[`hot_days_${p}`] = heat
		row[`hot_days_${p}_high`] = heat
		row[`dry_days_${p}`] = heat / 3
		row[`dry_days_${p}_high`] = heat / 3
		row[`rain_${p}`] = 1 + heat / 200
		row[`rain_${p}_high`] = 1 + heat / 200
	}
	return row as unknown as Scored
}
const now = { period: 2050, high: false } as const

describe('spot', () => {
	it('sorts a hotspot by its money against the middle', () => {
		expect(spot(country('A', 60, { adapt_pc: 2 }), now, 10).kind).toBe('under')
		expect(spot(country('B', 60, { adapt_pc: 7 }), now, 10).kind).toBe('less')
		expect(spot(country('C', 60, { adapt_pc: 12 }), now, 10).kind).toBe('ok')
	})

	it('leaves out countries below the pressure line, high income and without aid figures', () => {
		expect(spot(country('A', 0), now, 10).kind).toBe('calm')
		expect(spot(country('B', 60, { income: 'HIC' }), now, 10).kind).toBe('rich')
		expect(spot(country('C', 60, { adapt_pc: null }), now, 10).kind).toBe('nodata')
		expect(spot(country('D', 60), now, 10).pressure!).toBeGreaterThanOrEqual(HOTSPOT)
	})
})

describe('yearStats', () => {
	it('counts hotspots and the people in the underfunded ones, one row per period', () => {
		const rows = yearStats([country('A', 60, { adapt_pc: 1, pop_2026: 3e6 }), country('B', 60, { adapt_pc: 20 }), country('C', 0)], false, 10)
		expect(rows.map((r) => r.period)).toEqual([...PERIODS])
		expect(rows[0]).toMatchObject({ hotspots: 2, under: 1 })
		expect(rows[0]!.people).toBeCloseTo(3)
	})
})

describe('the bar', () => {
	it('moves who counts as a hotspot', () => {
		const half = country('A', 30, { adapt_pc: 1 })
		expect(spot(half, now, 10, 0.3).kind).toBe('under')
		expect(spot(half, now, 10, 0.7).kind).toBe('calm')
		expect(yearStats([half], false, 10, 0.3)[0]!.hotspots).toBe(1)
		expect(yearStats([half], false, 10, 0.7)[0]!.hotspots).toBe(0)
	})
})

describe('looking back', () => {
	const years = (from: number, to: number, t: (year: number) => number): SeriesPoint[] =>
		Array.from({ length: to - from + 1 }, (_, i) => ({ iso: 'A', year: from + i, kind: 'obs', t: t(from + i), fit: 0, lo: null, hi: null }))

	it('measures warming against 1995-2014', () => {
		const points = years(1981, 2024, (y) => (y > 2014 ? 21 : 20))
		expect(warmedBy(points, 2024)).toBeCloseTo(1)
		expect(warmedBy(points, 2000)).toBeCloseTo(0)
		expect(warmedBy(years(2005, 2024, () => 20), 2024)).toBeNull()
	})

	it('sets each country against the middle of the group that year', () => {
		const money = (v: number) => Array.from({ length: 25 }, () => v)
		const group = [country('A', 0, { pop_2026: 1e6 }), country('B', 0, { pop_2026: 1e6 }), country('C', 0, { pop_2026: 1e6 })]
		const history = new Map([['A', money(1)], ['B', money(10)], ['C', money(100)]])
		const found = pastYear(group, history, new Map(), 2020)
		expect(found.median).toBeCloseTo(10)
		expect(found.rows.map((r) => r.kind)).toEqual(['under', 'ok', 'ok'])
		expect(found.under).toBe(1)
	})

	it('has one step for every year back to 2012, then every fifth to 2080', () => {
		expect(WHEN[0]).toBe(2012)
		expect(WHEN.at(-1)).toBe(2080)
		expect(new Set(WHEN).size).toBe(WHEN.length)
	})
})
