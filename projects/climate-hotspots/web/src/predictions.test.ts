import { describe, expect, it } from 'vitest'
import { likely, odds, type PredictionTest } from './predictions'

const test = { calibration: [{ happened: 0.015 }, { happened: 0.125 }, { happened: 0.284 }, { happened: 0.37 }] } as PredictionTest

describe('predictions', () => {
	it('reads a score as the rate seen in testing, not the score itself', () => {
		expect(odds(0.14, test)).toBe('1 in 8')
		expect(odds(0.57, test)).toBe('1 in 3')
	})

	it('names only funders worth naming', () => {
		const f = (p: number) => ({ name: 'x', p, region: 0, climate: false })
		expect(likely([f(0.3), f(0.05)])).toHaveLength(1)
		expect(likely(undefined)).toEqual([])
	})
})
