/** Adaptation money against need: who gets less, and who more, than countries with a similar need. */
import type { Scored } from './score'
import { informRisk, type Outlook, worsening } from './worse'

/** Five measures of need per person. Only their order is used, so the scales do not matter. None is "the" need. */
export const MEASURES = [
	{ key: 'exposure', label: 'Climate exposure', value: (c: Scored) => c.score },
	{ key: 'pressure', label: 'Pressure by 2050', value: (c: Scored, o: Outlook) => worsening(c, o)?.score ?? null },
	{ key: 'inform', label: 'INFORM risk 2050', value: (c: Scored, o: Outlook) => (informRisk(c, o.high) == null ? null : informRisk(c, o.high)! / 10) },
	{ key: 'hazard', label: 'INFORM hazard 2050 (floods, cyclones, drought)', value: (c: Scored, o: Outlook) => ((o.high ? c.hazard_2050_high : c.hazard_2050) ?? null) },
	{ key: 'food', label: 'Undernourished people', value: (c: Scored) => c.undernourish ?? null }
] as const
export type MeasureKey = (typeof MEASURES)[number]['key']

export interface Share {
	/** Money per person divided by the median money per person of the countries nearest in need. */
	ratio: number
	/** US$ million a year short of that median; negative where money is above it. */
	short: number
}

export interface Gap {
	iso: string
	/** The median across the measures that have a figure. */
	ratio: number
	short: number
	/** US$ per person a year, and the median of countries with similar need (median across the measures). */
	perHead: number
	peers: number
	by: Partial<Record<MeasureKey, Share>>
	/** Under half of what similar countries get on every measure, or over twice it on every measure; "likely" when all but one of at least four measures agree. */
	verdict: 'less' | 'more' | 'likelyLess' | 'likelyMore' | 'mixed'
	/** How many measures were compared, and how many of them say under half and over twice. */
	n: number
	under: number
	over: number
}

const PEERS = 12

const median = (values: number[]) => {
	const sorted = [...values].sort((a, b) => a - b)
	const mid = sorted.length >> 1
	return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/**
 * Per measure, each country's adaptation money per person is set against the median of the 12
 * (`peerCount`) countries nearest in need (by rank on that measure). It does not say what is fair, only who
 * gets less or more than countries as needy as they are. Only recipients that are not high income
 * are in it, and a verdict stands only if every measure agrees.
 */
export function fundingGaps(scored: Scored[], outlook: Outlook, peerCount = PEERS): Map<string, Gap> {
	const group = scored.filter((c) => c.income !== 'HIC' && c.adapt_fin != null && c.pop)
	const by = new Map<string, Gap['by']>()
	const peers = new Map<string, number[]>()
	for (const m of MEASURES) {
		const have = group.flatMap((c) => {
			const v = m.value(c, outlook)
			return v == null ? [] : [{ c, need: v, perHead: (c.adapt_fin! * 1e6) / c.pop! }]
		})
		have.sort((a, b) => a.need - b.need)
		have.forEach((h, i) => {
			const near = have
				.map((other, j) => ({ other, away: Math.abs(i - j) }))
				.filter((n) => n.away > 0)
				.sort((a, b) => a.away - b.away)
				.slice(0, peerCount)
				.map((n) => n.other.perHead)
			const typical = median(near)
			by.set(h.c.iso, { ...by.get(h.c.iso), [m.key]: { ratio: h.perHead / typical, short: ((typical - h.perHead) * h.c.pop!) / 1e6 } })
			peers.set(h.c.iso, [...(peers.get(h.c.iso) ?? []), typical])
		})
	}
	const out = new Map<string, Gap>()
	for (const [iso, shares] of by) {
		const found = Object.values(shares)
		if (found.length < 3) continue
		const ratios = found.map((s) => s.ratio)
		const under = ratios.filter((r) => r < 0.5).length
		const over = ratios.filter((r) => r > 2).length
		const lean = ratios.length >= 4
		const c = group.find((g) => g.iso === iso)!
		out.set(iso, {
			iso,
			by: shares,
			ratio: median(ratios),
			short: median(found.map((s) => s.short)),
			perHead: (c.adapt_fin! * 1e6) / c.pop!,
			peers: median(peers.get(iso)!),
			n: ratios.length,
			under,
			over,
			verdict: under === ratios.length ? 'less' : over === ratios.length ? 'more' : lean && under === ratios.length - 1 && median(ratios) < 0.5 ? 'likelyLess' : lean && over === ratios.length - 1 && median(ratios) > 2 ? 'likelyMore' : 'mixed'
		})
	}
	return out
}

/** Map classes by how a country compares with others of similar need. */
export const GAP_CLASSES = [
	{ below: 0.5, color: '#b91c1c', label: 'under half' },
	{ below: 0.8, color: '#f97316', label: 'less' },
	{ below: 1.25, color: '#a3a3a3', label: 'about the same' },
	{ below: 2, color: '#60a5fa', label: 'more' },
	{ below: Infinity, color: '#1d4ed8', label: 'over twice' }
]
export const gapClass = (ratio: number) => GAP_CLASSES.find((c) => ratio < c.below)!

/** "0.35×", "2.4×". */
export const times = (ratio: number) => `${ratio < 1 ? ratio.toFixed(2) : ratio.toFixed(1)}×`

/** Fall in each donor's total aid in 2025, real terms (OECD preliminary data, April 2026). */
export const AID_CUTS: Record<string, number> = { 'United States': -56.9, Germany: -17.4, France: -11, 'United Kingdom': -11, Japan: -6 }

/**
 * By how much a country's adaptation money would fall if each of those five donors cut its adaptation
 * money as much as its total aid in 2025, and the share it gets from them. An illustration of exposure,
 * not a forecast: adaptation budgets are not known to have moved the same way.
 */
export function cutExposure(funder: { total: number; cut_donors?: Record<string, number> } | undefined) {
	if (!funder?.total || !funder.cut_donors) return null
	const money = Object.entries(funder.cut_donors)
	const share = money.reduce((sum, [, v]) => sum + v, 0) / funder.total
	const fall = money.reduce((sum, [donor, v]) => sum - (v * (AID_CUTS[donor] ?? 0)) / 100, 0) / funder.total
	return { share, fall }
}
