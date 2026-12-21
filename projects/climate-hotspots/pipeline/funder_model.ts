/**
 * Trains the funder forecast on the rows of predict_funders.py and writes data/predictions.json.
 * The forecast is the average of a logistic regression and boosted trees. It was chosen on
 * 2019-2021, then tested once on 2022-2024; it is written only if it beats the simple rules there.
 */
import { readFileSync, writeFileSync } from 'node:fs'

/** Country, funder, signals, arrived. */
type Row = [string, string, number[], number]
type Score = (row: Row) => number
type Node = { value: number } | { signal: number; bin: number; left: Node; right: Node }

const BINS = 32
const TREES = 200
const DEPTH = 3
const RATE = 0.05
const MIN_LEAF = 200
const LAMBDA = 5

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))

function logistic(train: Row[]): Score {
	const n = train.length
	const signals = train[0]![2].map((_, j) => j)
	const mean = signals.map((j) => train.reduce((s, r) => s + r[2][j]!, 0) / n)
	const sd = signals.map((j) => Math.sqrt(train.reduce((s, r) => s + (r[2][j]! - mean[j]!) ** 2, 0) / n) || 1)
	const scaled = (row: Row) => signals.map((j) => (row[2][j]! - mean[j]!) / sd[j]!)
	const x = train.map(scaled)
	const share = train.reduce((s, r) => s + r[3], 0) / n
	const w = [Math.log(share / (1 - share)), ...signals.map(() => 0)]
	const link = (v: number[]) => v.reduce((z, value, j) => z + w[j + 1]! * value, w[0]!)
	for (let step = 0; step < 1500; step++) {
		const gradient = w.map(() => 0)
		for (let i = 0; i < n; i++) {
			const error = sigmoid(link(x[i]!)) - train[i]![3]
			gradient[0]! += error
			for (let j = 0; j < signals.length; j++) gradient[j + 1]! += error * x[i]![j]!
		}
		for (let j = 0; j < w.length; j++) w[j]! -= gradient[j]! / n
	}
	return (row) => sigmoid(link(scaled(row)))
}

function trees(train: Row[]): Score {
	const n = train.length
	const signals = train[0]![2].map((_, j) => j)
	const edges = signals.map((j) => {
		const sorted = train.map((r) => r[2][j]!).sort((a, b) => a - b)
		return [...new Set(Array.from({ length: BINS - 1 }, (_, b) => sorted[Math.floor(((b + 1) * n) / BINS)]!))]
	})
	const binned = (row: Row) =>
		signals.map((j) => {
			let b = 0
			while (b < edges[j]!.length && row[2][j]! > edges[j]![b]!) b++
			return b
		})
	const x = train.map(binned)
	const share = train.reduce((s, r) => s + r[3], 0) / n
	const base = Math.log(share / (1 - share))
	const fitted = new Float64Array(n).fill(base)
	const g = new Float64Array(n)
	const h = new Float64Array(n)

	const grow = (rows: number[], level: number): Node => {
		let gSum = 0
		let hSum = 0
		for (const i of rows) {
			gSum += g[i]!
			hSum += h[i]!
		}
		const leaf = () => {
			const value = (-RATE * gSum) / (hSum + LAMBDA)
			for (const i of rows) fitted[i]! += value
			return { value }
		}
		if (level === DEPTH || rows.length < 2 * MIN_LEAF) return leaf()
		let best: { gain: number; signal: number; bin: number } | null = null
		for (const j of signals) {
			const gBin = new Float64Array(BINS)
			const hBin = new Float64Array(BINS)
			const nBin = new Float64Array(BINS)
			for (const i of rows) {
				const b = x[i]![j]!
				gBin[b]! += g[i]!
				hBin[b]! += h[i]!
				nBin[b]!++
			}
			let gl = 0
			let hl = 0
			let nl = 0
			for (let b = 0; b < edges[j]!.length; b++) {
				gl += gBin[b]!
				hl += hBin[b]!
				nl += nBin[b]!
				if (nl < MIN_LEAF || rows.length - nl < MIN_LEAF) continue
				const gain = (gl * gl) / (hl + LAMBDA) + (gSum - gl) ** 2 / (hSum - hl + LAMBDA) - (gSum * gSum) / (hSum + LAMBDA)
				if (!best || gain > best.gain) best = { gain, signal: j, bin: b }
			}
		}
		if (!best || best.gain <= 1e-6) return leaf()
		const { signal, bin } = best
		return {
			signal,
			bin,
			left: grow(rows.filter((i) => x[i]![signal]! <= bin), level + 1),
			right: grow(rows.filter((i) => x[i]![signal]! > bin), level + 1)
		}
	}

	const forest: Node[] = []
	const all = train.map((_, i) => i)
	for (let t = 0; t < TREES; t++) {
		for (let i = 0; i < n; i++) {
			const p = sigmoid(fitted[i]!)
			g[i] = p - train[i]![3]
			h[i] = p * (1 - p)
		}
		forest.push(grow(all, 0))
	}
	const walk = (node: Node, v: number[]): number => ('value' in node ? node.value : walk(v[node.signal]! <= node.bin ? node.left : node.right, v))
	return (row) => {
		const v = binned(row)
		return sigmoid(forest.reduce((s, tree) => s + walk(tree, v), base))
	}
}

function model(train: Row[]): Score {
	const a = logistic(train)
	const b = trees(train)
	return (row) => (a(row) + b(row)) / 2
}

/** The n highest scored rows of each country. */
function best(rows: Row[], score: number[], n: number) {
	const byCountry = new Map<string, number[]>()
	rows.forEach((r, i) => byCountry.set(r[0], [...(byCountry.get(r[0]) ?? []), i]))
	return new Map([...byCountry].map(([iso, list]) => [iso, list.sort((a, b) => score[b]! - score[a]!).slice(0, n)]))
}

function judge(rows: Row[], scorer: Score) {
	const score = rows.map(scorer)
	const order = score.map((_, i) => i).sort((a, b) => score[b]! - score[a]!)
	const yes = rows.reduce((s, r) => s + r[3], 0)
	// The chance that a pair that arrived was scored above one that did not.
	let above = 0
	let pairs = 0
	for (const i of order) {
		if (rows[i]![3]) above++
		else pairs += above
	}
	const named = [...best(rows, score, 3).values()].flat()
	return { score, auc: pairs / (yes * (rows.length - yes)), top3: named.reduce((s, i) => s + rows[i]![3], 0) / named.length }
}

const file = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as { last: number; frames: Record<string, Row[]> }
const { last } = file
const frame = (cut: number) => file.frames[cut]!
/** All cut-offs whose three later years are known by `year`. */
const until = (year: number) => Object.keys(file.frames).map(Number).filter((cut) => cut + 3 <= year).flatMap(frame)

const test = frame(last - 3)
const result = judge(test, model(until(last - 3)))
const rules = [0, 1].map((j) => judge(test, (r) => r[2][j]!)).concat(judge(test, (r) => r[2][0]! * r[2][2]!))
const round = (v: number) => Math.round(v * 1000) / 1000
const calibration = [[0, 0.1], [0.1, 0.25], [0.25, 0.5], [0.5, 1.01]].flatMap(([low, high]) => {
	const list = result.score.map((_, i) => i).filter((i) => result.score[i]! >= low! && result.score[i]! < high!)
	const mean = (f: (i: number) => number) => round(list.reduce((s, i) => s + f(i), 0) / list.length)
	return list.length ? [{ said: mean((i) => result.score[i]!), happened: mean((i) => test[i]![3]), pairs: list.length }] : []
})
const tested = {
	pairs: test.length,
	arrived: test.reduce((s, r) => s + r[3], 0),
	auc: round(result.auc),
	auc_rule: round(Math.max(...rules.map((r) => r.auc))),
	top3: round(result.top3),
	top3_rule: round(Math.max(...rules.map((r) => r.top3))),
	calibration
}
console.log(`test on ${last - 2}-${last}:`, tested)

let rows: unknown[] = []
if (tested.auc > tested.auc_rule && tested.top3 > tested.top3_rule) {
	const next = frame(last)
	const forecast = model(until(last))
	const score = next.map(forecast)
	// Every score, for test_iati.py; the page only needs the top five.
	writeFileSync(new URL('../raw/funder_scores.json', import.meta.url), JSON.stringify(next.map((r, i) => [r[0], r[1], score[i], r[2][0], r[2][1]])))
	rows = [...best(next, score, 5)]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([iso, list]) => ({
			iso,
			funders: list.map((i) => ({ name: next[i]![1], p: Math.round(score[i]! * 100) / 100, region: Math.round(next[i]![2][1]! * 100) / 100, climate: next[i]![2][4] === 1 }))
		}))
} else console.log('No forecast written: it does not beat the simple rules.')

const meta = { source: 'OECD climate-related development finance, recipient perspective', script: 'pipeline/funder_model.ts', period: `${last + 1}-${last + 3}`, test: tested }
writeFileSync(new URL('../data/predictions.json', import.meta.url), JSON.stringify({ rows, meta: [meta] }))
console.log(`predictions.json: ${rows.length} countries`)
