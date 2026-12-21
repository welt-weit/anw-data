import type { FeatureCollection } from 'geojson'
import { useEffect, useState } from 'react'
import { type Funder, mergeCountries, type Sources } from './merge'
import type { Predicted, Predictions, PredictionTest } from './predictions'
import type { Country } from './score'

/** Annual warming against 1995-2014 from CMIP6, 2015 to 2100, in the middle and the high scenario. */
export interface WarmingPath {
	iso: string
	middle: number[]
	high: number[]
}

export interface SeriesPoint {
	iso: string
	year: number
	kind: 'obs' | 'proj'
	t: number
	fit: number
	lo: number | null
	hi: number | null
}

export interface ClimateEvent {
	type: 'TC' | 'FL' | 'DR' | 'WF'
	level: 'Orange' | 'Red'
	date: string
	name: string
	lon: number
	lat: number
	iso: string[]
}


export const EVENT_TYPES = {
	TC: { label: 'Cyclone', color: '#8b5cf6' },
	FL: { label: 'Flood', color: '#0ea5e9' },
	DR: { label: 'Drought', color: '#ca8a04' },
	WF: { label: 'Wildfire', color: '#e11d48' }
} as const

export interface Briefing {
	iso: string
	text: string
}

export interface GcfCountry {
	iso: string
	projects: number
	/** US$ million of GCF money, all years. */
	approved: number
	/** Projects run through a national organisation with direct access. */
	national: number
	/** Paid out of what was approved, one-country projects only. */
	paid_share: number | null
	latest: { date: string; name: string; url: string }[]
}

/** Climate or resilience activities funders have published in IATI, started since 2025. */
export interface Recent {
	iso: string
	count: number
	/** Publisher and number of activities. */
	funders: [string, number][]
	activities: { title: string; by: string; start: string; usd: number | null; url: string }[]
}

export interface Data {
	/** Empty when iati.json is absent: local use until the publishers' licences are checked. */
	recent: Map<string, Recent>
	predictions: Predictions
	briefings: Map<string, string>
	funders: Map<string, Funder>
	/** Empty when gcf.json is absent: local use until GCF permits more. */
	gcf: Map<string, GcfCountry>
	/** Adaptation finance, US$ million, one value per year from 2000. */
	financeHistory: { iso: string; adaptation: number[] }[]
	/** Empty when events.json is absent: GDACS data stays local until its licence is confirmed. */
	events: ClimateEvent[]
	countries: Country[]
	series: Map<string, SeriesPoint[]>
	warming: Map<string, WarmingPath>
	outlines: FeatureCollection
}

async function load<T>(file: string): Promise<T> {
	const res = await fetch(`${import.meta.env.BASE_URL}${file}`)
	if (!res.ok) throw new Error(`${file}: ${res.status}`)
	return res.json() as Promise<T>
}

export function useData() {
	const [data, setData] = useState<Data | null>(null)
	const [error, setError] = useState<string | null>(null)
	useEffect(() => {
		const rows = <T,>(file: string) => load<{ rows: T[] }>(file).then((d) => d.rows)
		// Left out of some builds: events until their licence is confirmed, briefings until written.
		const optional = <T,>(file: string) => rows<T>(file).catch(() => [] as T[])
		Promise.all([
			rows<Sources['countries'][number]>('countries.json'),
			rows<SeriesPoint>('series.json'),
			rows<WarmingPath>('warming.json'),
			load<FeatureCollection>('countries.geojson'),
			rows<Sources['context'][number]>('context.json'),
			optional<ClimateEvent>('events.json'),
			rows<Sources['finance'][number]>('climate_finance.json'),
			rows<Sources['temperature'][number]>('temperature.json'),
			rows<Sources['water'][number]>('water.json'),
			rows<Sources['displacement'][number]>('displacement.json'),
			optional<Briefing>('briefings.json'),
			rows<Data['financeHistory'][number]>('finance_history.json'),
			rows<NonNullable<Sources['outlook']>[number]>('outlook.json'),
			rows<Funder>('funders.json'),
			rows<NonNullable<Sources['inform']>[number]>('inform.json'),
			rows<NonNullable<Sources['conflict']>[number]>('conflict.json'),
			optional<GcfCountry>('gcf.json'),
			optional<Recent>('iati.json'),
			load<{ rows: { iso: string; funders: Predicted[] }[]; meta: { test: PredictionTest }[] }>('predictions.json')
		])
			.then(([countries, series, warming, outlines, context, events, finance, temperature, water, displacement, briefings, financeHistory, outlook, funders, inform, conflict, gcf, recent, predicted]) => {
				const points = new Map<string, SeriesPoint[]>()
				for (const p of series) {
					const list = points.get(p.iso)
					if (list) list.push(p)
					else points.set(p.iso, [p])
				}
				setData({
					recent: new Map(recent.map((r) => [r.iso, r])),
					predictions: { byIso: new Map(predicted.rows.map((r) => [r.iso, r.funders])), test: predicted.meta[0]!.test },
					countries: mergeCountries({ countries, context, events, finance, temperature, water, displacement, outlook, funders, inform, conflict }),
					funders: new Map(funders.map((f) => [f.iso, f])),
					gcf: new Map(gcf.map((g) => [g.iso, g])),
					events,
					series: points,
					warming: new Map(warming.map((w) => [w.iso, w])),
					outlines,
					briefings: new Map(briefings.map((b) => [b.iso, b.text])),
					financeHistory
				})
			})
			.catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
	}, [])
	return { data, error }
}

/** `?theme=light|dark` fixes the theme, so an embedding page can match its own. */
export function useDarkMode() {
	const fixed = new URLSearchParams(window.location.search).get('theme')
	const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
	useEffect(() => {
		const media = window.matchMedia('(prefers-color-scheme: dark)')
		const update = () => setDark(media.matches)
		media.addEventListener('change', update)
		return () => media.removeEventListener('change', update)
	}, [])
	return fixed ? fixed === 'dark' : dark
}

export const percent = (v: number) => `${Math.round(v * 100)}%`
export const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
