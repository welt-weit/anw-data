/** Smoke test on the published files: they merge, score and compare without a missing or broken figure. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cutExposure, fundingGaps } from './gap'
import { mergeCountries } from './merge'
import { DEFAULT_WEIGHTS, scoreCountries } from './score'

const rows = (file: string) => JSON.parse(readFileSync(`${import.meta.dirname}/../../data/${file}.json`, 'utf8')).rows

describe('published data', () => {
	const funders = rows('funders') as { iso: string; total: number; cut_donors?: Record<string, number> }[]
	const countries = mergeCountries({
		countries: rows('countries'), context: rows('context'), events: [], finance: rows('climate_finance'), temperature: rows('temperature'),
		water: rows('water'), displacement: rows('displacement'), outlook: rows('outlook'), funders, inform: rows('inform'), conflict: rows('conflict')
	} as unknown as Parameters<typeof mergeCountries>[0])
	const scored = scoreCountries(countries, DEFAULT_WEIGHTS)

	it('scores every country with a finite figure', () => {
		expect(scored.length).toBeGreaterThan(150)
		expect(scored.filter((c) => !Number.isFinite(c.score))).toEqual([])
	})

	it('compares enough countries and every ratio is finite', () => {
		const gaps = [...fundingGaps(scored, { period: 2050, high: false }).values()]
		expect(gaps.length).toBeGreaterThan(60)
		expect(gaps.filter((g) => !Number.isFinite(g.ratio) || !Number.isFinite(g.short))).toEqual([])
		expect(gaps.some((g) => g.verdict === 'less')).toBe(true)
		expect(gaps.some((g) => g.verdict === 'more')).toBe(true)
	})

	it('keeps the aid-cut figures inside what is possible', () => {
		for (const f of funders) {
			const x = cutExposure(f)
			if (!x) continue
			expect(x.share).toBeGreaterThanOrEqual(0)
			expect(x.share).toBeLessThanOrEqual(1.0001)
			expect(x.fall).toBeLessThanOrEqual(0.5690001)
		}
	})
})
