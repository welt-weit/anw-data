import { Flex, HStack, IconButton, NativeSelect, Slider, Stack, Switch, Text } from '@chakra-ui/react'
import type { FeatureCollection } from 'geojson'
import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { type ClimateEvent, EVENT_TYPES } from './data'
import { type Exposed, MONEY_BANDS, moneyBand } from './exposed'
import { MapView, type Place } from './MapView'
import { Panel } from './Panel'
import { perHead, type Scored, scoreColor } from './score'
import { GAP_CLASSES, type Gap, gapClass, type MeasureKey, times } from './gap'
import { BAR_MAX, BAR_MIN, isPast, PAST_SPOTS, type PastYear, SPOTS, type SpotKind, spot, WHEN } from './hotspots'
import { growth, moreDryDays, moreHotDays, moreHumidDays, moreRain, type Outlook, PERIODS, projected, worsening } from './worse'

const NO_DATA = '#d4d4d8'

/** Not a hotspot: pale at no pressure, slate as it nears the bar, so the map moves in every year. */
const calmColor = (t: number) => {
	const from = [226, 232, 240]
	const to = [100, 116, 139]
	const k = Math.min(1, Math.max(0, t))
	return `rgb(${from.map((v, i) => Math.round(v + (to[i]! - v) * k)).join(',')})`
}

const above = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

export type Layer = 'both' | 'exposed' | 'exposure' | 'drought' | 'flood' | 'water' | 'local' | 'government' | 'gap' | 'gapExposure' | 'gapPressure' | 'gapInform' | 'gapCuts' | 'worse' | 'hotter' | 'humid' | 'drier' | 'downpours' | 'water2050' | 'people'

export const LAYERS: Record<Layer, { label: string; title: string }> = {
	both: { label: 'Hotspots and funding', title: 'Where the pressure is greatest, and who gets little' },
	exposed: { label: 'Money per person, exposed countries', title: 'The most exposed poorer countries, by the money they get' },
	exposure: { label: 'Exposure, all countries', title: 'Where climate exposure is highest' },
	drought: { label: 'Drought risk', title: 'Where drought risk is highest' },
	flood: { label: 'River flood risk', title: 'Where river flood risk is highest' },
	water: { label: 'Water stress', title: 'Where water is scarcest' },
	local: { label: 'Share through local NGOs', title: 'How much reaches local organisations first' },
	government: { label: 'Share through the government', title: 'How much goes to the government first' },
	gap: { label: 'Funding against need, all measures', title: 'Who gets less, and who more, than countries with a similar need' },
	gapExposure: { label: 'Against climate exposure', title: 'Funding against countries with a similar climate exposure' },
	gapPressure: { label: 'Against pressure by 2050', title: 'Funding against countries with a similar pressure by 2050' },
	gapInform: { label: 'Against INFORM risk 2050', title: 'Funding against countries with a similar INFORM risk' },
	gapCuts: { label: 'If the big donors cut as in 2025', title: 'The fall in adaptation money if the five donors that cut aid most in 2025 cut adaptation as much as their total aid (an illustration, not a forecast)' },
	worse: { label: 'All pressures together', title: 'Where the pressure is greatest' },
	hotter: { label: 'More days over 35°C', title: 'Where hot days increase most' },
	humid: { label: 'More humid-heat days', title: 'Where heat with humidity increases most' },
	drier: { label: 'Longer dry spells', title: 'Where the longest dry spell grows' },
	downpours: { label: 'Heavier downpours', title: 'Where the heaviest five days of rain grow' },
	water2050: { label: 'Water stress', title: 'Where water will be scarcest' },
	people: { label: 'Population growth', title: 'Where the most people are added' }
}

/** The layers that follow the period slider. */
const AHEAD = ['both', 'worse', 'hotter', 'humid', 'drier', 'downpours', 'water2050', 'people'] as const

/** A 0 to 1 value on the shared colour ramp, or grey where there is none. */
const plain = (value: number | null, tip: string) =>
	value == null ? { color: NO_DATA, heat: 0, tip: 'no figures' } : { color: scoreColor(Math.min(1, Math.max(0, value))), heat: above(value, 0.6, 1), tip }
const risk = (score: number | undefined, name: string) => plain(score == null ? null : score / 5, `${name} ${score?.toFixed(1)} of 5`)

interface Props {
	layers: Layer[]
	layer: Layer
	onLayer: (layer: Layer) => void
	outlines: FeatureCollection
	scored: Scored[]
	exposed: Exposed
	channels: Map<string, Record<string, number>>
	events: ClimateEvent[]
	gaps: Map<string, Gap>
	cuts: Map<string, { share: number; fall: number }>
	dark: boolean
	selected: string | null
	outlook: Outlook
	onOutlook: (outlook: Outlook | ((current: Outlook) => Outlook)) => void
	onSelect: (iso: string) => void
	/** The hotspot bar (0 to 1), and the year of the opening view: from 2012, or 2030 on. */
	bar: number
	onBar: (bar: number) => void
	when: number
	onWhen: (when: number | ((current: number) => number)) => void
	past: PastYear | null
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
	return (
		<Switch.Root size="sm" checked={checked} onCheckedChange={(e) => onChange(e.checked)}>
			<Switch.HiddenInput />
			<Switch.Control />
			<Switch.Label>{label}</Switch.Label>
		</Switch.Root>
	)
}

function Swatch({ color, label }: { color: string; label: string }) {
	return (
		<HStack gap="1">
			<span style={{ width: 8, height: 8, borderRadius: 4, background: color }} />
			<Text>{label}</Text>
		</HStack>
	)
}

export function MapPanel({ layers, layer, onLayer, outlines, scored, exposed, channels, events, gaps, cuts, dark, selected, outlook, onOutlook, onSelect, bar, onBar, when, onWhen, past }: Props) {
	const [hotspots, setHotspots] = useState(true)
	const [showEvents, setShowEvents] = useState(false)
	const [playing, setPlaying] = useState(false)
	const ahead = (AHEAD as readonly Layer[]).includes(layer)

	const both = layer === 'both'
	const steps: readonly number[] = both ? WHEN : PERIODS
	const here = both ? when : outlook.period

	useEffect(() => {
		if (!playing || !ahead) return
		const timer = window.setInterval(
			() => (both ? onWhen((w) => WHEN[(WHEN.indexOf(w) + 1) % WHEN.length]!) : onOutlook((o) => ({ ...o, period: PERIODS[(PERIODS.indexOf(o.period) + 1) % PERIODS.length]! }))),
			both ? 500 : 700
		)
		return () => window.clearInterval(timer)
	}, [playing, ahead, both, onOutlook, onWhen])

	const places = useMemo<Place[]>(() => {
		const group = new Set(exposed.rows.map((c) => c.iso))
		return scored.map((c) => {
			const look = () => {
				switch (layer) {
					case 'both': {
							if (past) {
								const row = past.rows.find((r) => r.c.iso === c.iso)
								if (!row) return { color: SPOTS.calm.color, heat: 0, tip: `not in the most exposed group, ${when}` }
								const warm = row.warm == null ? '' : `, ${row.warm >= 0 ? '+' : ''}${row.warm.toFixed(1)}°C against 1995-2014`
								const money = row.perHead == null ? 'no aid figure' : `${perHead(row.perHead)} per person a year (the group's middle: ${perHead(past.median)})`
								return { color: SPOTS[row.kind].color, heat: row.warm != null && row.warm > 0 ? 0.2 + 0.8 * above(row.warm, 0, 1.5) : 0, tip: `${when}: ${money}${warm}` }
							}
							const { kind, pressure } = spot(c, outlook, exposed.median, bar)
							if (pressure == null) return plain(null, '')
							const money = c.adapt_pc == null ? 'no aid figures' : `${perHead(c.adapt_pc)} of adaptation money per person a year`
							if (kind === 'calm') return { color: calmColor(pressure / bar), heat: 0, tip: `pressure ${Math.round(pressure * 100)} of 100 in ${outlook.period}, ${money}` }
							return { color: SPOTS[kind].color, heat: 0.25 + 0.75 * above(pressure, bar, Math.max(0.7, bar + 0.1)), tip: `hotspot in ${outlook.period}: pressure ${Math.round(pressure * 100)} of 100, ${money}` }
						}
						case 'exposed': {
						if (!group.has(c.iso)) return { color: NO_DATA, heat: 0, tip: 'not in this group: richer, or less exposed' }
						const band = moneyBand(c.adapt_pc!, exposed.median)
						return { color: band.color, heat: c.adapt_pc! < exposed.median / 2 ? 0.8 : 0, tip: `${perHead(c.adapt_pc!)} per person a year` }
					}
					case 'exposure':
						return { color: scoreColor(c.score), heat: above(c.score, 0.6, 0.85), tip: `exposure rank ${c.rank}` }
					case 'drought':
						return risk(c.drought_risk, 'drought risk')
					case 'flood':
						return risk(c.flood_risk, 'river flood risk')
					case 'water':
						return risk(c.water_stress_aq, 'water stress')
					case 'local': {
						// Ten percent tops out the scale: nearly everywhere is far below it.
						const share = channels.has(c.iso) ? (channels.get(c.iso)!.local_ngo ?? 0) : null
						return plain(share == null ? null : share / 10, `${share?.toFixed(1)}% of adaptation money through local NGOs`)
					}
					case 'government': {
						const share = channels.has(c.iso) ? (channels.get(c.iso)!.government ?? 0) : null
						return plain(share == null ? null : share / 100, `${share?.toFixed(0)}% of adaptation money to the government`)
					}
					case 'gapCuts': {
						const found = cuts.get(c.iso)
						return found ? plain(found.fall / 0.3, `${Math.round(found.share * 100)}% of adaptation money from the five donors that cut most; down ${Math.round(found.fall * 100)}% if each cut as its total aid did`) : plain(null, '')
					}
					case 'gap':
					case 'gapExposure':
					case 'gapPressure':
					case 'gapInform': {
						const found = gaps.get(c.iso)
						const key = ({ gapExposure: 'exposure', gapPressure: 'pressure', gapInform: 'inform' } as Record<string, MeasureKey>)[layer]
						const ratio = key ? found?.by[key]?.ratio : found?.ratio
						if (!found || ratio == null) return { color: NO_DATA, heat: 0, tip: 'not compared: high income, or no aid figures' }
						const class_ = gapClass(ratio)
						return { color: class_.color, heat: ratio < 0.5 ? 0.8 : 0, tip: `${perHead(found.perHead)} per person a year, ${times(ratio)} what countries of similar need get${key ? '' : found.verdict === 'mixed' ? '' : ', on every measure'}` }
					}
					case 'worse': {
						const found = worsening(c, outlook)
						if (!found) return plain(null, '')
						// Stretched: nearly all scores fall between 0.1 and 0.6.
						return { color: scoreColor((found.score - 0.1) / 0.5), heat: above(found.score, 0.45, 0.7), tip: `pressure ${Math.round(found.score * 100)} of 100, most from ${found.main}` }
					}
					case 'hotter': {
						const more = moreHotDays(c, outlook)
						return plain(more == null ? null : more / 60, `${Math.round(more ?? 0)} more days over 35°C by ${outlook.period}`)
					}
					case 'humid': {
						const more = moreHumidDays(c, outlook)
						return plain(more == null ? null : more / 60, `${Math.round(more ?? 0)} more days with a heat index over 35°C by ${outlook.period}`)
					}
					case 'drier': {
						const more = moreDryDays(c, outlook)
						return plain(more == null ? null : more / 20, `longest dry spell ${(more ?? 0) >= 0 ? '+' : ''}${Math.round(more ?? 0)} days by ${outlook.period}`)
					}
					case 'downpours': {
						const more = moreRain(c, outlook)
						return plain(more == null ? null : more / 0.3, `heaviest five days of rain ${(more ?? 0) >= 0 ? '+' : ''}${Math.round((more ?? 0) * 100)}% by ${outlook.period}`)
					}
					case 'water2050': {
						const stress = projected(c, 'water', outlook)
						return plain(stress == null ? null : stress / 5, `water stress ${stress?.toFixed(1)} of 5 in ${outlook.period}`)
					}
					case 'people': {
						const up = growth(c, outlook)
						return plain(up, `population ${(up ?? 0) >= 0 ? '+' : ''}${Math.round((up ?? 0) * 100)}% by ${Math.min(outlook.period, 2050)}`)
					}
				}
			}
			const { color, heat, tip } = look()
			return { iso: c.iso, lon: c.lon, lat: c.lat, color, heat, tip: `${c.name}: ${tip}` }
		})
	}, [scored, exposed, channels, gaps, cuts, layer, outlook, bar, when, past])

	const recent = useMemo(() => {
		const from = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)
		return events.filter((e) => e.date >= from)
	}, [events])
	const shown = useMemo(() => (showEvents ? recent : []), [showEvents, recent])

	return (
		<Panel
			title={LAYERS[layer].title}
			actions={
				<HStack gap="4" wrap="wrap">
					{layers.length > 1 && <NativeSelect.Root size="sm" w="auto">
						<NativeSelect.Field aria-label="Map layer" value={layer} onChange={(e) => onLayer(e.currentTarget.value as Layer)}>
							{layers.map((key) => (
								<option key={key} value={key}>{LAYERS[key].label}</option>
							))}
						</NativeSelect.Field>
						<NativeSelect.Indicator />
					</NativeSelect.Root>}
					<Toggle label="Hotspots" checked={hotspots} onChange={setHotspots} />
					{events.length > 0 && <Toggle label="Disasters, last 12 months" checked={showEvents} onChange={setShowEvents} />}
				</HStack>
			}
		>
			<Flex gap="4" wrap="wrap" textStyle="xs" color="fg.muted" align="center">
				{layer === 'both' ? (
						(past ? (['under', 'less', 'ok', 'calm'] as SpotKind[]) : (['under', 'less', 'ok', 'rich', 'calm'] as SpotKind[])).map((kind) => <Swatch key={kind} color={SPOTS[kind].color} label={past ? PAST_SPOTS[kind] : SPOTS[kind].label} />)
					) : layer.startsWith('gap') && layer !== 'gapCuts' ? (
					<>
						<Text>Money per person against countries of similar need:</Text>
						{[...GAP_CLASSES, { color: NO_DATA, label: 'not compared' }].map((band) => <Swatch key={band.label} color={band.color} label={band.label} />)}
					</>
				) : layer === 'exposed' ? (
					[...MONEY_BANDS, { color: NO_DATA, label: 'not in the group' }].map((band) => <Swatch key={band.label} color={band.color} label={band.label} />)
				) : (
					<HStack gap="2">
						<Text>lower</Text>
						<span style={{ width: 120, height: 8, borderRadius: 4, background: `linear-gradient(90deg, ${scoreColor(0)}, ${scoreColor(0.5)}, ${scoreColor(1)})` }} />
						<Text>higher</Text>
					</HStack>
				)}
				{showEvents && Object.values(EVENT_TYPES).map((t) => <Swatch key={t.label} color={t.color} label={t.label} />)}
			</Flex>
			{ahead && (
				<HStack gap="6" wrap="wrap" align="start">
					<IconButton aria-label={playing ? 'Pause' : 'Play through the years'} size="sm" rounded="full" onClick={() => setPlaying(!playing)}>
						{playing ? <Pause /> : <Play />}
					</IconButton>
					<Slider.Root flex="1" minW="48" min={0} max={steps.length - 1} step={1} value={[steps.indexOf(here)]} aria-label={['Period']} onValueChange={(e) => { setPlaying(false); if (both) onWhen(WHEN[e.value[0]!]!); else onOutlook({ ...outlook, period: PERIODS[e.value[0]!]! }) }}>
						<Slider.Control>
							<Slider.Track>
								<Slider.Range />
							</Slider.Track>
							<Slider.Thumbs />
							<Slider.Marks marks={steps.map((p, i) => ({ value: i, label: p % 10 === 0 ? String(p) : '' }))} />
						</Slider.Control>
					</Slider.Root>
					<Toggle label="High emissions" checked={outlook.high} onChange={(high) => onOutlook({ ...outlook, high })} />
				</HStack>
			)}
				{both && (
				<Stack gap="2">
					{!isPast(when) && <HStack gap="4" wrap="wrap">
						<Text textStyle="xs" color="fg.muted" flexShrink={0}>Hotspot from pressure {Math.round(bar * 100)} of 100</Text>
						<Slider.Root w="48" size="sm" min={BAR_MIN * 100} max={BAR_MAX * 100} step={5} value={[Math.round(bar * 100)]} aria-label={['Hotspot bar']} onValueChange={(e) => onBar(e.value[0]! / 100)}>
							<Slider.Control>
								<Slider.Track>
									<Slider.Range />
								</Slider.Track>
								<Slider.Thumbs />
							</Slider.Control>
						</Slider.Root>
					</HStack>}
					<Text textStyle="xs" color="fg.muted">
						{isPast(when)
							? 'Looking back there is no pressure score, so the group is the most exposed poorer countries. Money is what each got that year (three-year mean) per person living there today; the glow is measured warming against 1995-2014. Funders only began marking adaptation money in 2010, so part of the rise in the early years is better reporting, not more money.'
							: `A hotspot is pressure of ${Math.round(bar * 100)} of 100 or more (heat, dry spells, downpours, water stress, population growth). Money is held at its 2020-24 level in every year: this shows pressure growing against money that does not, not a forecast of funding.`}
					</Text>
				</Stack>
			)}
			<Flex direction="column" borderRadius="lg" overflow="hidden">
				<MapView outlines={outlines} places={places} hotspots={hotspots} events={shown} dark={dark} selected={selected} onSelect={onSelect} />
			</Flex>
		</Panel>
	)
}
