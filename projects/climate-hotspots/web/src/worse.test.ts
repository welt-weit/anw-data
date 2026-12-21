import { describe, expect, it } from 'vitest'
import type { Country } from './score'
import { bothTop, growth, topShare, worsening } from './worse'

const country = { iso: 'XXX', pop_2026: 10, pop_2030: 11, pop_2050: 20, hot_days_now: 100, hot_days_2030: 90, hot_days_2050: 160, water_2030: 5, water_2050: 5 } as Country

describe('worsening', () => {
	it('averages the pressures that have figures, a fall counting as nothing', () => {
		expect(worsening(country, { period: 2050, high: false })!.score).toBeCloseTo(1)
		expect(worsening(country, { period: 2030, high: false })!.score).toBeCloseTo((0 + 1 + 0.1) / 3)
	})

	it('gives no score on fewer than three pressures, and none for a scenario without figures', () => {
		expect(worsening({ ...country, water_2050: undefined }, { period: 2050, high: false })).toBeNull()
		expect(worsening(country, { period: 2050, high: true })).toBeNull()
	})

	it('marks only what both rankings put at the top', () => {
		const rows = [
			{ ...country, iso: 'A', inform_2050: 3 },
			{ ...country, iso: 'B', inform_2050: 9, water_2050: 4 },
			{ ...country, iso: 'C', inform_2050: 8, water_2050: 1 }
		]
		expect([...bothTop(rows, { period: 2050, high: false }, 2)]).toEqual(['B'])
	})

	it('says how often a place in the top survives other weightings', () => {
		const base = { ...country, rain_now: 10, rain_2050: 10, hot_days_2050: 150, water_2050: 4, pop_2050: 18 }
		const rows = [
			{ ...base, iso: 'A' },
			{ ...base, iso: 'B', water_2050: 1, pop_2050: 11, hot_days_2050: 101 }
		]
		const share = topShare(rows, { period: 2050, high: false }, 1, 200)
		expect(share.get('A')).toBe(1)
		expect(share.get('B')).toBe(0)
	})

	it('keeps the 2050 population for 2080', () => {
		expect(growth(country, { period: 2080, high: false })).toBe(growth(country, { period: 2050, high: false }))
	})
})
