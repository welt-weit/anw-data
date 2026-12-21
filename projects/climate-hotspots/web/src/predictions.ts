/** The funder forecast of pipeline/predict_funders.py, read as the odds it earned in testing. */
export interface Predicted {
	name: string
	/** The model's own probability. */
	p: number
	/** Share of the region the funder already works in. */
	region: number
	/** Already funds other climate work in the country. */
	climate: boolean
}

export interface PredictionTest {
	pairs: number
	arrived: number
	auc: number
	auc_rule: number
	top3: number
	top3_rule: number
	calibration: { said: number; happened: number; pairs: number }[]
}

export interface Predictions {
	byIso: Map<string, Predicted[]>
	test: PredictionTest
}

/** Below this a funder is not worth naming: in testing, fewer than 1 in 50 of those arrived. */
const WORTH_NAMING = 0.1

export const likely = (funders: Predicted[] | undefined) => (funders ?? []).filter((f) => f.p >= WORTH_NAMING)

/** "1 in 3": how often a pair the model scored like this did arrive in the test years. */
export function odds(p: number, test: PredictionTest) {
	const limits = [0.1, 0.25, 0.5, 1.01]
	const bin = limits.findIndex((limit) => p < limit)
	// Past the last tested band, the highest one that was tested stands.
	const happened = test.calibration[Math.min(bin, test.calibration.length - 1)]!.happened
	return `1 in ${Math.round(1 / happened)}`
}

/** Map classes by the top funder's probability: one probability inside each tested band. */
export const ARRIVAL_BANDS = [
	{ below: 0.1, p: 0.05, color: 0 },
	{ below: 0.25, p: 0.15, color: 0.35 },
	{ below: 0.5, p: 0.35, color: 0.7 },
	{ below: 1.01, p: 0.6, color: 1 }
]

export const arrivalBand = (p: number) => ARRIVAL_BANDS.find((band) => p < band.below)!

export const why = (f: Predicted) => [f.region > 0 ? `in ${Math.round(f.region * 100)}% of the region` : null, f.climate ? 'funds other climate work here' : null].filter(Boolean).join(', ')
