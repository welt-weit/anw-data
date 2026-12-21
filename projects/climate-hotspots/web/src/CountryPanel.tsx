import { Badge, Box, Progress, HStack, Link, SimpleGrid, Stack, Stat, Table, Tabs, Text } from '@chakra-ui/react'
import { CountryMoney, Temperature } from './Charts'
import { Funders } from './Funders'
import type { Funder } from './merge'
import { meanEnding } from './exposed'
import { type ClimateEvent, compact, EVENT_TYPES, type GcfCountry, type Recent, percent, type SeriesPoint, type WarmingPath } from './data'
import { Panel } from './Panel'
import { likely, odds, type Predictions, why } from './predictions'
import { perHead, type Scored, usd } from './score'
import { type Gap, MEASURES, times } from './gap'
import { chanceText, growth, informRisk, moreRain, type Outlook, projected, worsening } from './worse'

interface Props {
	country: Scored
	points: SeriesPoint[]
	warming?: WarmingPath
	events: ClimateEvent[]
	outlook: Outlook
	briefing?: string
	/** Adaptation commitments, US$ million, one value per year from 2000. */
	history?: number[]
	funder?: Funder
	gcf?: GcfCountry
	predictions: Predictions
	recent?: Recent
	gap?: Gap
	cut?: { share: number; fall: number }
	/** The tab to open on. */
	tab: 'money' | 'funders' | 'overview'
}

const INCOME: Record<string, string> = { LIC: 'Low income', LMC: 'Lower-middle income', UMC: 'Upper-middle income', HIC: 'High income' }

function Figure({ label, value }: { label: string; value: string }) {
	return (
		<Stat.Root size="sm">
			<Stat.Label>{label}</Stat.Label>
			<Stat.ValueText>{value}</Stat.ValueText>
		</Stat.Root>
	)
}

/** The page's forecast: funders with no adaptation money here lately that may bring some. */
function Arriving({ predictions, iso }: { predictions: Predictions; iso: string }) {
	const funders = likely(predictions.byIso.get(iso)).slice(0, 3)
	return (
		<Stack gap="2" borderWidth="1px" borderRadius="lg" p="4">
			<Text textStyle="sm" fontWeight="bold">Funders that may arrive, 2025-2027</Text>
			{funders.length === 0 && <Text textStyle="sm" color="fg.muted">None stands out.</Text>}
			{funders.map((f) => (
				<HStack key={f.name} justify="space-between" align="flex-start" gap="4" textStyle="sm">
					<Box>
						<Text>{f.name}</Text>
						<Text textStyle="xs" color="fg.muted">{why(f)}</Text>
					</Box>
					<Badge size="lg" colorPalette="brand" flexShrink={0}>{odds(f.p, predictions.test)}</Badge>
				</HStack>
			))}
			<Text textStyle="xs" color="fg.muted">A forecast: at least US$ 1 million for adaptation from a funder that gave none here in 2020-2024. The odds are how often similar cases came true in 2022-2024. The OECD has not yet published 2025 or 2026.</Text>
		</Stack>
	)
}

const orNone = (v: number | null | undefined, format: (v: number) => string) => (v == null ? 'no data' : format(v))

const SHOWN = [2030, 2050, 2080] as const

/** The country's own figures for three of the years. */
function Ahead({ country: c, outlook }: { country: Scored; outlook: Outlook }) {
	const { high } = outlook
	const percentUp = (v: number | null) => (v == null ? 'n/a' : `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`)
	const rows: [string, (o: Outlook) => string][] = [
		['Pressure, 0 to 100', (o) => { const w = worsening(c, o); return w ? String(Math.round(w.score * 100)) : 'n/a' }],
		['Days over 35°C', (o) => projected(c, 'hot_days', o)?.toFixed(0) ?? 'n/a'],
		['Heat index over 35°C, days', (o) => projected(c, 'humid_days', o)?.toFixed(0) ?? 'n/a'],
		['Longest dry spell, days', (o) => projected(c, 'dry_days', o)?.toFixed(0) ?? 'n/a'],
		['Heaviest 5 days of rain', (o) => percentUp(moreRain(c, o))],
		['Water stress, 0 to 5', (o) => projected(c, 'water', o)?.toFixed(1) ?? 'n/a'],
		['Population against 2026', (o) => percentUp(growth(c, o))]
	]
	const risk = informRisk(c, high)
	const now = worsening(c, outlook)
	return (
		<>
		{now && (
			<Stack gap="2" mb="4">
				<Text textStyle="sm" fontWeight="bold">{`Pressure around ${outlook.period}: ${Math.round(now.score * 100)} of 100`}</Text>
				{now.parts.map((p) => (
					<HStack key={p.label} gap="3" textStyle="xs">
						<Text w="36" flexShrink={0}>{p.label}</Text>
						<Progress.Root flex="1" size="xs" value={p.score * 100}>
							<Progress.Track rounded="full">
								<Progress.Range />
							</Progress.Track>
						</Progress.Root>
					</HStack>
				))}
			</Stack>
		)}
		{risk != null && (
			<Box mb="4">
				<Figure label="INFORM crisis risk, today → 2050, of 10" value={`${c.inform_now?.toFixed(1) ?? 'n/a'} → ${risk.toFixed(1)}`} />
			</Box>
		)}
		{(c.conflict_chance != null || c.coping_gap != null) && (
			<SimpleGrid columns={2} gap="4" mb="4">
				<Figure label="Armed violence in a month, next year (VIEWS)" value={c.conflict_chance == null ? 'no data' : `${chanceText(c.conflict_chance)} chance`} />
				<Figure label="Lack of coping capacity today, of 10 (INFORM)" value={c.coping_gap?.toFixed(1) ?? 'no data'} />
			</SimpleGrid>
		)}
		<Table.Root size="sm" mb="4" fontVariantNumeric="tabular-nums">
			<Table.Header>
				<Table.Row>
					<Table.ColumnHeader>{high ? 'High emissions' : 'Middle scenario'}</Table.ColumnHeader>
					{SHOWN.map((p) => <Table.ColumnHeader key={p} textAlign="end">{p}</Table.ColumnHeader>)}
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{rows.map(([label, value]) => (
					<Table.Row key={label}>
						<Table.Cell>{label}</Table.Cell>
						{SHOWN.map((p) => <Table.Cell key={p} textAlign="end">{value({ period: p, high })}</Table.Cell>)}
					</Table.Row>
				))}
			</Table.Body>
		</Table.Root>
		</>
	)
}

export function CountryPanel({ country: c, points, warming, events, briefing, history, funder, gcf, predictions, recent, outlook, gap, cut, tab }: Props) {
	const own = events.filter((e) => e.iso.includes(c.iso)).reverse()
	// Development banks' reporting is only usable from 2013, so the first full average ends in 2015.
	const money = Array.from({ length: 10 }, (_, i) => 2015 + i).flatMap((y) => {
		const received = meanEnding(history, y)
		return received == null ? [] : [{ year: y, received }]
	})
	return (
		<Panel title={c.name} note={[c.region, INCOME[c.income ?? '']].filter(Boolean).join(' · ')}>
			<SimpleGrid columns={3} gap="4">
				<Figure label="Adaptation money per person" value={orNone(c.adapt_pc, perHead)} />
				<Figure label="Exposure rank" value={`${c.rank}`} />
				<Figure label={`Days over 35°C, now to ${outlook.period}`} value={projected(c, 'hot_days', outlook) == null ? 'no data' : `${Math.round(c.hot_days_now ?? 0)} → ${Math.round(projected(c, 'hot_days', outlook)!)}`} />
			</SimpleGrid>
			{briefing && (
				<Box bg="brand.subtle" borderRadius="lg" p="4">
					<Text textStyle="sm">{briefing}</Text>
					<Text textStyle="xs" color="fg.muted" mt="2">Written by AI from the figures on this page. Check them before quoting.</Text>
				</Box>
			)}
			{tab !== 'overview' && c.adapt_fin != null && <Arriving predictions={predictions} iso={c.iso} />}
			<Tabs.Root defaultValue={tab} size="sm" lazyMount>
				<Tabs.List>
					<Tabs.Trigger value="money">Money</Tabs.Trigger>
					{recent && <Tabs.Trigger value="recent">Since 2025 ({recent.count})</Tabs.Trigger>}
					<Tabs.Trigger value="funders">Funders</Tabs.Trigger>
					<Tabs.Trigger value="overview">Climate</Tabs.Trigger>
					<Tabs.Trigger value="context">Figures</Tabs.Trigger>
					{events.length > 0 && <Tabs.Trigger value="events">Disasters ({own.length})</Tabs.Trigger>}
				</Tabs.List>
				<Tabs.Content value="money">
					{c.adapt_fin == null ? (
						<Text textStyle="sm" color="fg.muted">Not an aid recipient, or no figures.</Text>
					) : (
						<>
							{gap && (
								<Stack gap="1" mb="4" borderWidth="1px" borderRadius="lg" p="4">
									<Text textStyle="sm" fontWeight="bold">{`${perHead(gap.perHead)} per person a year: ${times(gap.ratio)} what countries of similar need get (${perHead(gap.peers)})`}</Text>
									{MEASURES.map((m) => (
										<Text key={m.key} textStyle="xs" color="fg.muted">{`${m.label}: ${gap.by[m.key] ? `${times(gap.by[m.key]!.ratio)}` : 'no figure'}`}</Text>
									))}
									{cut && cut.share > 0 && <Text textStyle="xs" color="fg.muted">{`${Math.round(cut.share * 100)}% of its adaptation money comes from the five donors that cut aid most in 2025; down ${Math.round(cut.fall * 100)}% if each cut as its total aid did.`}</Text>}
									<Text textStyle="xs" color="fg.muted">{gap.verdict === 'less' ? 'Under half on every measure.' : gap.verdict === 'more' ? 'Over twice on every measure.' : 'The measures do not all agree.'}</Text>
								</Stack>
							)}
							<SimpleGrid columns={2} gap="4" mb="4">
								<Figure label="Adaptation finance a year" value={usd(c.adapt_fin)} />
								<Figure label="All climate finance a year" value={orNone(c.climate_fin, usd)} />
								<Figure label="Of which development banks" value={c.climate_fin ? percent((c.mdb_fin ?? 0) / c.climate_fin) : 'no data'} />
							</SimpleGrid>
							{money.length > 0 && <CountryMoney years={money} />}
							<Text textStyle="xs" color="fg.muted" mt="2">Adaptation commitments, three-year averages. These are commitments; disbursement can be lower.</Text>
						</>
					)}
				</Tabs.Content>
				{recent && (
					<Tabs.Content value="recent">
						<Stack gap="4">
							<Text textStyle="sm">Publishing most: {recent.funders.map(([name, n]) => `${name} (${n})`).join(', ')}.</Text>
							{recent.activities.map((a) => (
								<Box key={a.url} textStyle="sm">
									<Link href={a.url} target="_blank" rel="noreferrer" colorPalette="brand">{a.title}</Link>
									<Text textStyle="xs" color="fg.muted">{[a.by, a.start.slice(0, 7), a.usd == null ? null : usd(a.usd)].filter(Boolean).join(' · ')}</Text>
								</Box>
							))}
							<Text textStyle="xs" color="fg.muted">The largest activities published by funders in IATI, picked by words such as climate or resilience in the title. Some are only partly about climate, and not every funder publishes.</Text>
						</Stack>
					</Tabs.Content>
				)}
				<Tabs.Content value="funders">
					<Funders funder={funder} gcf={gcf} />
				</Tabs.Content>
				<Tabs.Content value="overview">
					<Ahead country={c} outlook={outlook} />
					<Temperature points={points} path={warming} />
					<Text textStyle="xs" color="fg.muted" mt="2">
						Degrees above the 1995-2014 average. Grey: measured, ERA5 country average. Lines: the median of the CMIP6 climate models, middle scenario (SSP2-4.5) and high emissions (SSP5-8.5). {c.gridded ? '' : 'No country average is available, so the measured line is a single point at the capital.'}
					</Text>
				</Tabs.Content>
				<Tabs.Content value="context">
					<SimpleGrid columns={2} gap="4">
						<Figure label="2026 humanitarian plan funded" value={c.plan_cov == null ? 'no plan' : percent(c.plan_cov)} />
						<Figure label="Measured warming per decade, 1981-2025" value={`${c.t_slope.toFixed(2)}°`} />
						<Figure label="Water stress" value={c.water_stress_aq_label ?? 'no data'} />
						<Figure label="Drought risk" value={c.drought_risk_label ?? 'no data'} />
						<Figure label="River flood risk" value={c.flood_risk_label ?? 'no data'} />
						<Figure label="Displaced inside the country" value={orNone(c.idps, (v) => compact.format(v))} />
						<Figure label="Fled abroad" value={orNone(c.abroad, (v) => compact.format(v))} />
						<Figure label="Refugees hosted" value={orNone(c.hosted, (v) => compact.format(v))} />
						<Figure label="Development aid per person" value={orNone(c.aid_pc, (v) => `US$ ${v.toFixed(0)}`)} />
						<Figure label="CO₂ per person" value={orNone(c.co2_pc, (v) => `${v.toFixed(1)} t`)} />
						<Figure label="Share of all CO₂ ever" value={orNone(c.co2_cum_share, (v) => `${v.toFixed(v < 1 ? 2 : 1)}%`)} />
						<Figure label="Farming share of economy" value={orNone(c.agri_gdp, (v) => `${v.toFixed(0)}%`)} />
						<Figure label="Forest cover" value={orNone(c.forest, (v) => `${v.toFixed(0)}%`)} />
						<Figure label="Renewable energy" value={orNone(c.renewables, (v) => `${v.toFixed(0)}%`)} />
					</SimpleGrid>
				</Tabs.Content>
				<Tabs.Content value="events">
					<Stack gap="2" maxH="260px" overflowY="auto">
						{own.length === 0 && <Text textStyle="sm" color="fg.muted">No Orange or Red climate alerts since 2021.</Text>}
						{own.map((e) => (
							<HStack key={`${e.type}${e.date}${e.name}`} gap="2" align="flex-start" textStyle="sm">
								<Badge colorPalette={e.level === 'Red' ? 'red' : 'orange'}>{EVENT_TYPES[e.type].label}</Badge>
								<Text flex="1" lineClamp={2}>{e.name}</Text>
								<Text color="fg.muted" whiteSpace="nowrap">{e.date}</Text>
							</HStack>
						))}
					</Stack>
				</Tabs.Content>
			</Tabs.Root>
		</Panel>
	)
}
