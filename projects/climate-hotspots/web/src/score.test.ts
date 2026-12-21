import { describe, expect, it } from 'vitest'
import data from '../../data/countries.json'
import { type Country, DEFAULT_WEIGHTS, scoreColor, scoreCountries } from './score'

const countries = data.rows as Country[]

describe('scoreCountries', () => {
	it('scores climate only, highest first', () => {
		const out = scoreCountries(countries, DEFAULT_WEIGHTS)
		expect(out[0]!.rank).toBe(1)
		expect(out[0]!.score).toBeGreaterThanOrEqual(out[1]!.score)
		const poorer = countries.map((c) => ({ ...c, gdp: 1, pop: 1 }))
		expect(scoreCountries(poorer, DEFAULT_WEIGHTS).map((c) => c.iso)).toEqual(out.map((c) => c.iso))
	})

	it('scores nothing when every weight is zero', () => {
		expect(scoreCountries(countries, DEFAULT_WEIGHTS.map(() => 0))).toEqual([])
	})

	it('runs the colour ramp end to end', () => {
		expect(scoreColor(0)).toBe('rgb(253,230,138)')
		expect(scoreColor(1)).toBe('rgb(127,29,29)')
	})
})
