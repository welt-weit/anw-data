import type { Projections } from './worse'

export interface Country extends Partial<Projections> {
	/** World Bank income group: LIC, LMC, UMC or HIC. */
	income?: string | null
	iso: string
	name: string
	region: string
	lat: number
	lon: number
	pop: number | null
	gdp: number | null
	t_slope: number
	t_base: number
	t_sd: number
	t_2035: number
	t_2035_lo: number
	t_2035_hi: number
	emergence: number
	rain_cv: number
	/** WRI Aqueduct baseline scores, 0 (low) to 5. */
	water_stress_aq?: number
	water_stress_aq_label?: string
	drought_risk?: number
	drought_risk_label?: string
	flood_risk?: number
	flood_risk_label?: string
	/** UNHCR, latest year: displaced inside, gone abroad, and hosted from elsewhere. */
	idps?: number | null
	abroad?: number | null
	hosted?: number | null
	displaced_share?: number | null
	/** Projections by others: CMIP6 warming against 1995-2014, days above 35 C, population, water. */
	warm_2050?: number
	warm_2050_high?: number
	pop_2026?: number
	/** Percent of adaptation money delivered through NGOs of the country itself. */
	local_share?: number | null
	/** False where ERA5 has no country average and the capital-point figures of countries.json remain. */
	gridded?: boolean
	/** INFORM Climate Change crisis risk, 0 to 10: today, and 2050 in the two scenarios. */
	inform_now?: number
	inform_2050?: number
	inform_2050_high?: number
	/** INFORM's lack of coping capacity today, 0 to 10. */
	coping_gap?: number
	/** INFORM's hazard and exposure in 2050 (floods, cyclones, drought, sea level), 0 to 10. */
	hazard_2050?: number
	hazard_2050_high?: number
	/** VIEWS, next twelve months: monthly chance of 25 or more battle deaths, and expected deaths. */
	conflict_chance?: number
	conflict_deaths?: number
	pop_growth_2035: number | null
	undernourish: number | null
	ag_empl: number | null
	water_stress: number | null
	coast5m: number | null
	poverty: number | null
	elec: number | null
	water_basic: number | null
	pm25: number | null
	plan_name: string | null
	plan_cov: number | null
	/** From context.json: latest value only. */
	aid_pc?: number | null
	forest?: number | null
	renewables?: number | null
	agri_gdp?: number | null
	co2_pc?: number | null
	co2_cum_share?: number | null
	/** Orange and Red GDACS climate events, 2021-2025. Absent when events.json is not there. */
	events?: number | null
	/** OECD CRS marker-tagged commitments, US$ million a year, 2020-2024. Only for aid recipients. */
	climate_fin?: number | null
	adapt_fin?: number | null
	adapt_pc?: number | null
	/** The development banks' share of climate_fin. */
	mdb_fin?: number | null
}

export interface Scored extends Country {
	score: number
	rank: number
}

interface Factor {
	label: string
	weight: number
	value: (c: Country) => number | null
}

/** Climate only: income, population and money are never part of the score. */
export const FACTORS: Factor[] = [
	{ label: 'Warming by 2050 (CMIP6)', weight: 3, value: (c) => (c.warm_2050 == null ? null : c.warm_2050 / c.t_sd) },
	{ label: 'Drought risk', weight: 2, value: (c) => c.drought_risk ?? null },
	{ label: 'Water stress', weight: 1, value: (c) => c.water_stress_aq ?? null },
	{ label: 'River flood risk', weight: 1, value: (c) => c.flood_risk ?? null },
	{ label: 'Rainfall variability (past)', weight: 1, value: (c) => c.rain_cv },
	{ label: 'Living below 5 m elevation', weight: 1, value: (c) => c.coast5m },
	// Off by default: events.json is not in every build.
	{ label: 'Climate disasters 2021-2025', weight: 0, value: (c) => c.events ?? null }
]

export const DEFAULT_WEIGHTS = FACTORS.map((f) => f.weight)

/** Position of v among the known values, 0 to 1. */
function percentile(values: (number | null)[]) {
	const sorted = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b)
	return (v: number | null) => {
		if (v == null || !Number.isFinite(v)) return null
		let lo = 0
		let hi = sorted.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (sorted[mid]! < v) lo = mid + 1
			else hi = mid
		}
		return lo / Math.max(1, sorted.length - 1)
	}
}

/** Weighted mean of percentiles; a missing factor is skipped and the rest re-weighted. */
export function scoreCountries(countries: Country[], weights: number[], reference: Country[] = countries): Scored[] {
	const ranks = FACTORS.map((f) => percentile(reference.map(f.value)))
	return countries
		.flatMap((c) => {
			let sum = 0
			let total = 0
			FACTORS.forEach((f, i) => {
				const p = ranks[i]!(f.value(c))
				const w = weights[i] ?? 0
				if (p == null || w <= 0) return
				sum += p * w
				total += w
			})
			return total ? [{ ...c, score: sum / total, rank: 0 }] : []
		})
		.sort((a, b) => b.score - a.score)
		.map((c, i) => ({ ...c, rank: i + 1 }))
}

const STOPS = [
	[253, 230, 138],
	[249, 115, 22],
	[127, 29, 29]
]

export function scoreColor(score: number): string {
	const t = Math.min(1, Math.max(0, score)) * 2
	const i = Math.min(1, Math.floor(t))
	const rgb = STOPS[i]!.map((from, k) => Math.round(from + (STOPS[i + 1]![k]! - from) * (t - i)))
	return `rgb(${rgb.join(',')})`
}

const SHORT_NAMES: Record<string, string> = { PRK: 'North Korea', KOR: 'South Korea', COD: 'DR Congo', COG: 'Congo' }
/** For charts and headlines: "Iran, Islamic Rep." becomes "Iran", without confusing the two Koreas or Congos. */
export const shortName = (c: { iso: string; name: string }) => SHORT_NAMES[c.iso] ?? c.name.split(',')[0]!

/** US$ million as text. */
export const usd = (millions: number) => {
	if (millions >= 1000) return `US$ ${(millions / 1000).toFixed(1)} billion`
	if (millions > 0 && millions < 1) return 'under US$ 1 million'
	return `US$ ${Math.round(millions)} million`
}
/** The same for narrow table columns. */
export const usdShort = (millions: number) => usd(millions).replace('US$ ', '$').replace(' billion', 'bn').replace(' million', 'm')
/** Dollars per person, with a decimal only where it says something. */
export const perHead = (dollars: number) => `US$ ${dollars.toFixed(dollars < 10 ? 1 : 0)}`
