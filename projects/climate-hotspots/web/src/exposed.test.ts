import { describe, expect, it } from 'vitest'
import { exposedAndUnderfunded, meanEnding, moneyBand } from './exposed'
import type { Scored } from './score'

const country = (iso: string, income: string, score: number, adapt_pc: number | null) => ({ iso, income, score, adapt_pc }) as Scored

describe('exposedAndUnderfunded', () => {
	const scored = [
		country('RICH', 'HIC', 0.99, 0),
		country('A', 'LIC', 0.9, 20),
		country('NODATA', 'LIC', 0.85, null),
		country('B', 'LMC', 0.8, 2),
		country('C', 'LIC', 0.7, 0.5),
		country('D', 'LMC', 0.6, 1),
		country('E', 'LMC', 0.5, 1),
		country('F', 'LIC', 0.4, 1)
	]

	it('takes the most exposed third of poorer countries, then orders by money', () => {
		const out = exposedAndUnderfunded(scored)
		expect(out.of).toBe(6)
		expect(out.rows.map((c) => c.iso)).toEqual(['B', 'A'])
		expect(out.median).toBe(11)
	})

	it('copes with no countries', () => {
		expect(exposedAndUnderfunded([])).toEqual({ rows: [], median: 0, of: 0 })
	})

	it('bands money against the middle of the group', () => {
		expect(moneyBand(1, 10).label).toContain('less than half')
		expect(moneyBand(7, 10).label).toBe('below the middle')
		expect(moneyBand(10, 10).label).toBe('above the middle')
	})

	it('averages three years ending in the one asked for', () => {
		const series = Array.from({ length: 25 }, (_, i) => i)
		expect(meanEnding(series, 2024)).toBe(23)
		expect(meanEnding([1, 2], 2024)).toBeNull()
	})
})
