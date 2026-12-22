import { describe, expect, it } from 'vitest'
import { cutExposure, fundingGaps } from './gap'
import type { Scored } from './score'

const country = (iso: string, over: Partial<Scored>) => ({ iso, name: iso, income: 'LMC', pop: 100, adapt_fin: 10, score: 0.5, inform_2050: 5, hazard_2050: 5, ...over }) as Scored
const outlook = { period: 2050, high: false } as const

describe('fundingGaps', () => {
	const rows = () => [
		...Array.from({ length: 14 }, (_, k) => country(`P${k}`, { score: 0.5 + k * 0.001, inform_2050: 5, adapt_fin: 10 })),
		country('LOW', { score: 0.5005, inform_2050: 5, adapt_fin: 1 }),
		country('HIGH', { score: 0.4995, inform_2050: 5, adapt_fin: 40 })
	]

	it('sets money per person against countries of similar need', () => {
		const gaps = fundingGaps(rows(), outlook)
		expect(gaps.get('LOW')!.verdict).toBe('less')
		expect(gaps.get('LOW')!.short).toBeGreaterThan(0)
		expect(gaps.get('HIGH')!.verdict).toBe('more')
		expect(gaps.get('HIGH')!.short).toBeLessThan(0)
		expect(gaps.get('P3')!.verdict).toBe('mixed')
	})

	it('leaves high income and countries without money out', () => {
		const gaps = fundingGaps([...rows(), country('R', { income: 'HIC' }), country('N', { adapt_fin: null })], outlook)
		expect(gaps.has('R')).toBe(false)
		expect(gaps.has('N')).toBe(false)
	})

	it('calls it mixed when the measures disagree', () => {
		const similar = Array.from({ length: 12 }, (_, k) => country(`Q${k}`, { score: 0.8, inform_2050: 2, hazard_2050: 2, adapt_fin: 1 }))
		const others = Array.from({ length: 12 }, (_, k) => country(`P${k}`, { score: 0.5, inform_2050: 5, hazard_2050: 5, adapt_fin: 10 }))
		const gaps = fundingGaps([...others, ...similar, country('X', { score: 0.9, inform_2050: 9, hazard_2050: 9, adapt_fin: 1 })], outlook)
		expect(gaps.get('X')!.by.exposure!.ratio).toBeCloseTo(1)
		expect(gaps.get('X')!.by.inform!.ratio).toBeLessThan(0.5)
		expect(gaps.get('X')!.verdict).toBe('mixed')
	})
})

describe('cutExposure', () => {
	it('weighs each donor by its own fall in aid', () => {
		const out = cutExposure({ total: 100, cut_donors: { 'United States': 20, Germany: 10 } })!
		expect(out.share).toBeCloseTo(0.3)
		expect(out.fall).toBeCloseTo((20 * 0.569 + 10 * 0.174) / 100)
		expect(cutExposure(undefined)).toBeNull()
	})
})

describe('likely verdicts', () => {
	it('names a country likely when all but one of the measures agree', () => {
		// The twelve countries nearest on hazard also get little, so that one measure does not agree.
		const peers = Array.from({ length: 30 }, (_, k) => country(`P${k}`, { score: 0.3 + k * 0.01, inform_2050: 3 + k * 0.1, hazard_2050: 3 + k * 0.1, undernourish: 5 + k, adapt_fin: k >= 18 ? 1 : 10 }))
		const odd = country('ODD', { score: 0.45, inform_2050: 4.5, hazard_2050: 9.9, undernourish: 20, adapt_fin: 1 })
		const g = fundingGaps([...peers, odd], { period: 2050, high: false }).get('ODD')!
		expect(g.n).toBe(4)
		expect(g.under).toBe(3)
		expect(g.verdict).toBe('likelyLess')
	})
})
