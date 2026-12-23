import { Badge, Flex, HStack, Progress, Stack, Table, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { type Exposed, meanEnding, moneyBand } from './exposed'
import { HOTSPOT, type PastYear, SPOTS, spot } from './hotspots'
import type { Layer } from './MapPanel'
import type { Funder } from './merge'
import { Panel } from './Panel'
import { perHead, type Scored, usdShort } from './score'
import { type Gap, times } from './gap'
import { bothTop, chanceText, topShare, growth, informRisk, moreDryDays, moreHotDays, moreHumidDays, moreRain, type Outlook, projected, worsening } from './worse'

interface Column {
	label: string
	numeric?: boolean
	cell: (c: Scored) => ReactNode
}

function Countries({ rows, columns, selected, onSelect }: { rows: Scored[]; columns: Column[]; selected: string | null; onSelect: (iso: string) => void }) {
	return (
		<Table.ScrollArea maxH="520px">
			<Table.Root size="sm" interactive stickyHeader fontVariantNumeric="tabular-nums">
				<Table.Header>
					<Table.Row>
						<Table.ColumnHeader>Country</Table.ColumnHeader>
						{columns.map((col) => (
							<Table.ColumnHeader key={col.label} textAlign={col.numeric ? 'end' : 'start'}>{col.label}</Table.ColumnHeader>
						))}
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{rows.map((c) => (
						<Table.Row key={c.iso} cursor="pointer" tabIndex={0} data-selected={c.iso === selected || undefined} onClick={() => onSelect(c.iso)} onKeyDown={(e) => e.key === 'Enter' && onSelect(c.iso)}>
							<Table.Cell fontWeight="medium">{c.name}</Table.Cell>
							{columns.map((col) => (
								<Table.Cell key={col.label} textAlign={col.numeric ? 'end' : 'start'}>{col.cell(c)}</Table.Cell>
							))}
						</Table.Row>
					))}
				</Table.Body>
			</Table.Root>
		</Table.ScrollArea>
	)
}

interface ListProps {
	selected: string | null
	onSelect: (iso: string) => void
}

const funderOf = (funders: Map<string, Funder>, iso: string) => <Text minW="32" whiteSpace="normal">{funders.get(iso)?.providers[0]?.[0] ?? 'none'}</Text>

export function ExposedList({ exposed, history, actions, ...list }: ListProps & { exposed: Exposed; history: Map<string, number[]>; actions: ReactNode }) {
	const change = (c: Scored) => {
		const then = meanEnding(history.get(c.iso), 2015)
		const now = meanEnding(history.get(c.iso), 2024)
		return then == null || now == null ? 'n/a' : `${usdShort(then)} → ${usdShort(now)}`
	}
	return (
		<Panel
			title={`${exposed.rows.length} exposed countries, least money first`}
			note={`The most exposed third of ${exposed.of} low and lower-middle income countries, by the World Bank's groups. The middle one gets ${perHead(exposed.median)} of adaptation money per person a year. Per person counts against very large countries.`}
			actions={actions}
		>
			<Countries
				{...list}
				rows={exposed.rows}
				columns={[
					{ label: 'Per person a year', numeric: true, cell: (c) => <Text color={moneyBand(c.adapt_pc!, exposed.median).color} _dark={{ filter: 'brightness(1.6)' }} fontWeight="bold">{perHead(c.adapt_pc!)}</Text> },
					{ label: 'Total a year', numeric: true, cell: (c) => usdShort(c.adapt_fin!) },
					{ label: '2013-15 → 2022-24', numeric: true, cell: change },
					{ label: 'Rank', numeric: true, cell: (c) => c.rank }
				]}
			/>
		</Panel>
	)
}

const CHANNELS: [string, string][] = [
	['government', 'Recipient governments'],
	['un', 'UN agencies'],
	['donor_ngo', 'NGOs from donor countries'],
	['donor_public', 'Public bodies in donor countries'],
	['local_private', 'Local companies and banks'],
	['intl_ngo', 'International NGOs'],
	['local_ngo', 'Local NGOs']
]

/** Percent of all recipients' money by first recipient. */
export function channelShares(funders: Map<string, Funder>) {
	const all = [...funders.values()]
	const total = all.reduce((s, f) => s + f.total, 0)
	return CHANNELS.map(([key, label]) => ({ key, label, value: total ? all.reduce((s, f) => s + f.total * (f.channels[key] ?? 0), 0) / total : 0 }))
}

/** Small recipients would top the list on one project. */
const MIN_TOTAL = 20

export function MoneyList({ scored, funders, ...list }: ListProps & { scored: Scored[]; funders: Map<string, Funder> }) {
	const share = (c: Scored, key: string) => funders.get(c.iso)!.channels[key] ?? 0
	const rows = scored.filter((c) => (funders.get(c.iso)?.total ?? 0) >= MIN_TOTAL).sort((a, b) => share(b, 'local_ngo') - share(a, 'local_ngo'))
	return (
		<Panel title="Who it goes to first" note="All adaptation commitments 2020-2024 by the first recipient. What is passed on later is not recorded.">
			<Stack gap="2">
				{channelShares(funders).map((r) => (
					<Flex key={r.key} align="center" gap="4" textStyle="sm">
						<Text w={{ base: '32', md: '56' }} flexShrink={0}>{r.label}</Text>
						<Progress.Root flex="1" size="sm" value={r.value}>
							<Progress.Track rounded="full">
								<Progress.Range />
							</Progress.Track>
						</Progress.Root>
						<Text w="12" textAlign="end" fontVariantNumeric="tabular-nums">{r.value.toFixed(1)}%</Text>
					</Flex>
				))}
			</Stack>
			<Text textStyle="sm" fontWeight="bold">By country, most through local NGOs first</Text>
			<Countries
				{...list}
				rows={rows}
				columns={[
					{ label: 'Local NGOs', numeric: true, cell: (c) => `${share(c, 'local_ngo').toFixed(1)}%` },
					{ label: 'Government', numeric: true, cell: (c) => `${share(c, 'government').toFixed(0)}%` },
					{ label: 'Total a year', numeric: true, cell: (c) => usdShort(funders.get(c.iso)!.total) },
					{ label: 'Largest funder', cell: (c) => funderOf(funders, c.iso) }
				]}
			/>
			<Text textStyle="xs" color="fg.muted">Countries receiving at least US$ {MIN_TOTAL} million a year.</Text>
		</Panel>
	)
}

const signed = (v: number | null, unit = '') => (v == null ? 'n/a' : `${v >= 0 ? '+' : ''}${Math.round(v)}${unit}`)

const SORTS: Partial<Record<Layer, { by: string; value: (c: Scored, o: Outlook) => number | null }>> = {
	worse: { by: 'overall pressure', value: (c, o) => worsening(c, o)?.score ?? null },
	hotter: { by: 'added days over 35°C', value: moreHotDays },
	humid: { by: 'added humid-heat days', value: moreHumidDays },
	drier: { by: 'longer dry spells', value: moreDryDays },
	downpours: { by: 'heavier downpours', value: moreRain },
	water2050: { by: 'water stress', value: (c, o) => projected(c, 'water', o) },
	people: { by: 'population growth', value: growth }
}

const poorer = (c: Scored) => (c.income === 'LIC' || c.income === 'LMC') && (c.pop ?? 0) >= 1e6

/** The poorer countries where the chosen pressure is greatest. */
export function ranked(scored: Scored[], layer: Layer, outlook: Outlook) {
	const sort = SORTS[layer] ?? SORTS.worse!
	return {
		by: sort.by,
		rows: scored
			.filter((c) => poorer(c) && sort.value(c, outlook) != null)
			.sort((a, b) => sort.value(b, outlook)! - sort.value(a, outlook)!)
			.slice(0, 30)
	}
}

export function OutlookList({ scored, layer, outlook, ...list }: ListProps & { scored: Scored[]; layer: Layer; outlook: Outlook }) {
	const { by, rows } = ranked(scored, layer, outlook)
	const percentUp = (v: number | null) => signed(v == null ? null : v * 100, '%')
	// INFORM only projects 2050, so agreement is only marked there.
	const agreed = outlook.period === 2050 ? bothTop(scored.filter(poorer), outlook) : new Set<string>()
	const share = topShare(scored.filter(poorer), outlook)
	const pressure = (c: Scored) => {
		const found = worsening(c, outlook)
		return found ? Math.round(found.score * 100) : 'n/a'
	}
	const risk = (c: Scored) => (
		<HStack justify="flex-end" gap="2">
			{agreed.has(c.iso) && <Badge colorPalette="brand">both top 10</Badge>}
			<Text>{informRisk(c, outlook.high)?.toFixed(1) ?? 'n/a'}</Text>
		</HStack>
	)
	return (
		<Panel title={`${outlook.period}: top 30 by ${by}`} note="Low and lower-middle income countries with at least a million people, national averages. Changes are against 1995-2014, population against 2026. Projections by others: CMIP6, WRI Aqueduct and the World Bank. INFORM risk is the EU's 2050 estimate of humanitarian crisis risk, which also counts conflict and the ability to cope. In top 10: how often the country is there when the five parts are weighted at random, 1,000 times; bold from 80%.">
			<Countries
				{...list}
				rows={rows}
				columns={[
					{ label: 'Pressure, 0 to 100', numeric: true, cell: pressure },
					{ label: 'In top 10, % of weightings', numeric: true, cell: (c) => <Text fontWeight={(share.get(c.iso) ?? 0) >= 0.8 ? 'bold' : undefined}>{`${Math.round((share.get(c.iso) ?? 0) * 100)}%`}</Text> },
					{ label: 'Money per person', numeric: true, cell: (c) => (c.adapt_pc == null ? 'n/a' : perHead(c.adapt_pc)) },
					{ label: 'INFORM risk 2050, 0 to 10', numeric: true, cell: risk },
					{ label: 'Armed violence, next year', numeric: true, cell: (c) => (c.conflict_chance == null ? 'n/a' : chanceText(c.conflict_chance)) },
					{ label: 'Lack of coping today, 0 to 10', numeric: true, cell: (c) => c.coping_gap?.toFixed(1) ?? 'n/a' },
					{ label: 'Days over 35°C', numeric: true, cell: (c) => signed(moreHotDays(c, outlook)) },
					{ label: 'Humid-heat days', numeric: true, cell: (c) => signed(moreHumidDays(c, outlook)) },
					{ label: 'Dry spell, days', numeric: true, cell: (c) => signed(moreDryDays(c, outlook)) },
					{ label: 'Downpours', numeric: true, cell: (c) => percentUp(moreRain(c, outlook)) },
					{ label: 'Water, 0 to 5', numeric: true, cell: (c) => projected(c, 'water', outlook)?.toFixed(1) ?? 'n/a' },
					{ label: 'People', numeric: true, cell: (c) => percentUp(growth(c, outlook)) }
				]}
			/>
		</Panel>
	)
}

export function GapList({ scored, gaps, cuts, ...list }: ListProps & { scored: Scored[]; gaps: Map<string, Gap>; cuts: Map<string, { share: number; fall: number }> }) {
	const poor = scored.filter((c) => (c.income === 'LIC' || c.income === 'LMC') && gaps.has(c.iso))
	const sure = (verdict: 'less' | 'more') => poor.filter((c) => gaps.get(c.iso)!.verdict === verdict)
	const likely = (verdict: 'less' | 'more') => poor.filter((c) => gaps.get(c.iso)!.verdict === (verdict === 'less' ? 'likelyLess' : 'likelyMore'))
	const byShort = (verdict: 'less' | 'more') => (a: Scored, b: Scored) => (verdict === 'less' ? 1 : -1) * (gaps.get(b.iso)!.short - gaps.get(a.iso)!.short)
	const section = (verdict: 'less' | 'more') => [...sure(verdict).sort(byShort(verdict)), ...likely(verdict).sort(byShort(verdict))].slice(0, 20)
	const columns = (sign: 1 | -1): Column[] => [
		{ label: sign === 1 ? 'Measures under half' : 'Measures over twice', numeric: true, cell: (c) => `${sign === 1 ? gaps.get(c.iso)!.under : gaps.get(c.iso)!.over} of ${gaps.get(c.iso)!.n}` },
		{ label: 'Per person a year', numeric: true, cell: (c) => perHead(gaps.get(c.iso)!.perHead) },
		{ label: 'Similar need gets', numeric: true, cell: (c) => perHead(gaps.get(c.iso)!.peers) },
		{ label: 'Against', numeric: true, cell: (c) => times(gaps.get(c.iso)!.ratio) },
		{ label: 'If the big donors cut', numeric: true, cell: (c) => (cuts.get(c.iso) ? `-${Math.round(cuts.get(c.iso)!.fall * 100)}%` : 'n/a') },
		{ label: sign === 1 ? 'Short, US$ m a year' : 'Above, US$ m a year', numeric: true, cell: (c) => Math.round(sign * gaps.get(c.iso)!.short).toLocaleString('en') }
	]
	const less = section('less')
	const more = section('more')
	return (
		<>
			<Panel title={`Less than countries of similar need (${sure('less').length}${likely('less').length ? `, and ${likely('less').length} likely` : ''})`} note="Low and lower-middle income countries whose money per person is under half of what the 12 countries nearest in need get, on every measure of need, listed first, then the likely ones where all but one of at least four measures agree. Short: the difference, times the population. The map also shows upper-middle income countries. Adaptation commitments 2020-2024, loans included. If the big donors cut: the fall in adaptation money if the United States, Germany, France, the United Kingdom and Japan each cut as much as their total aid fell in 2025.">
				<Countries {...list} rows={less} columns={columns(1)} />
			</Panel>
			<Panel title={`More than countries of similar need (${sure('more').length}${likely('more').length ? `, and ${likely('more').length} likely` : ''})`} note="The same, the other way: over twice as much on every measure. Small island states are exposed to sea-level rise and cyclones, which none of the measures counts, so a high figure there is not necessarily too much.">
				<Countries {...list} rows={more} columns={columns(-1)} />
			</Panel>
		</>
	)
}

/** The hotspots of one year, those getting the least money first. */
export function HotspotList({ scored, median, outlook, bar = HOTSPOT, ...list }: ListProps & { scored: Scored[]; median: number; outlook: Outlook; bar?: number }) {
	const found = scored.flatMap((c) => {
		const s = spot(c, outlook, median, bar)
		return s.kind === 'calm' || s.kind === 'rich' ? [] : [{ c, ...s }]
	})
	const order = { under: 0, less: 1, ok: 2, nodata: 3 } as const
	found.sort((a, b) => order[a.kind as keyof typeof order] - order[b.kind as keyof typeof order] || b.pressure! - a.pressure!)
	const rows = found.map((f) => f.c)
	const kinds = new Map(found.map((f) => [f.c.iso, f]))
	return (
		<Panel title={`${rows.length} hotspots in ${outlook.period}, least money first`} note={`Pressure of ${Math.round(bar * 100)} of 100 or more. Money per person is set against the middle one of the most exposed poorer countries (${perHead(median)} a year), held at its 2020-24 level.`}>
			{rows.length === 0 && <Text color="fg.muted">No country reaches that pressure yet. Move the slider on.</Text>}
			<Countries
				{...list}
				rows={rows}
				columns={[
					{ label: 'Pressure of 100', numeric: true, cell: (c) => Math.round(kinds.get(c.iso)!.pressure! * 100) },
					{ label: 'Per person a year', numeric: true, cell: (c) => <Text color={SPOTS[kinds.get(c.iso)!.kind].color} _dark={{ filter: 'brightness(1.6)' }} fontWeight="bold">{c.adapt_pc == null ? 'n/a' : perHead(c.adapt_pc)}</Text> },
					{ label: 'People now, millions', numeric: true, cell: (c) => (c.pop_2026 ? Math.round(c.pop_2026 / 1e6) : 'n/a') }
				]}
			/>
		</Panel>
	)
}

/** The most exposed poorer countries in a past year, least money first. */
export function PastList({ past, ...list }: ListProps & { past: PastYear }) {
	const order = { under: 0, less: 1, ok: 2, nodata: 3, rich: 4, calm: 5 } as const
	const rows = [...past.rows].sort((a, b) => order[a.kind] - order[b.kind] || (a.perHead ?? 0) - (b.perHead ?? 0))
	const by = new Map(rows.map((r) => [r.c.iso, r]))
	return (
		<Panel title={`${rows.length} most exposed countries in ${past.year}, least money first`} note={`The most exposed third of the low and lower-middle income countries. The middle one got ${perHead(past.median)} of adaptation money per person that year (three-year mean).`}>
			<Countries
				{...list}
				rows={rows.map((r) => r.c)}
				columns={[
					{ label: 'Per person a year', numeric: true, cell: (c) => <Text color={SPOTS[by.get(c.iso)!.kind].color} _dark={{ filter: 'brightness(1.6)' }} fontWeight="bold">{by.get(c.iso)!.perHead == null ? 'n/a' : perHead(by.get(c.iso)!.perHead!)}</Text> },
					{ label: 'Warming so far', numeric: true, cell: (c) => (by.get(c.iso)!.warm == null ? 'n/a' : `${by.get(c.iso)!.warm! >= 0 ? '+' : ''}${by.get(c.iso)!.warm!.toFixed(1)}°C`) },
					{ label: 'People now, millions', numeric: true, cell: (c) => (c.pop_2026 ? Math.round(c.pop_2026 / 1e6) : 'n/a') }
				]}
			/>
		</Panel>
	)
}
