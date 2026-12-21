import { Accordion, Box, Center, Flex, Grid, Heading, NativeSelect, Spinner, Stack, Tabs, Text } from '@chakra-ui/react'
import { useEffect, useMemo, useState } from 'react'
import { CountryPanel } from './CountryPanel'
import { type Data, percent, useDarkMode, useData } from './data'
import { exposedAndUnderfunded } from './exposed'
import { cutExposure, fundingGaps } from './gap'
import { ArrivalList, channelShares, ExposedList, GapList, MoneyList, OutlookList, ranked } from './Lists'
import { type Layer, MapPanel } from './MapPanel'
import { DEFAULT_WEIGHTS, perHead, scoreCountries, shortName } from './score'
import { Weights } from './Weights'
import { type Outlook, PERIODS } from './worse'

/** `?view=map|list` renders one panel of a question alone, for iframes. */
const params = new URLSearchParams(window.location.search)
const view = params.get('view')

/** Each question has one map, one list and the country card. `?tab=` links to one. */
const QUESTIONS = {
	gap: { label: 'Where are the gaps?', layers: ['gap', 'gapExposure', 'gapPressure', 'gapInform', 'gapCuts'], card: 'money' },
	outlook: { label: 'Where does it get worse?', layers: ['worse', 'hotter', 'humid', 'drier', 'downpours', 'water2050', 'people'], card: 'overview' },
	exposed: { label: 'Who is exposed and gets little?', layers: ['exposed', 'exposure', 'drought', 'water', 'flood'], card: 'money' },
	money: { label: 'Who receives the money?', layers: ['local', 'government', 'arrival'], card: 'funders' }
} as const satisfies Record<string, { label: string; layers: readonly Layer[]; card: string }>
type Question = keyof typeof QUESTIONS

export function App() {
	const dark = useDarkMode()
	const { data, error } = useData()

	useEffect(() => {
		document.documentElement.classList.toggle('dark', dark)
		document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
	}, [dark])

	if (error) return <Center h="100vh"><Text>The data could not be loaded ({error}).</Text></Center>
	if (!data) return <Center h="100vh"><Spinner size="lg" /></Center>
	return <Dashboard data={data} dark={dark} />
}

function Dashboard({ data, dark }: { data: Data; dark: boolean }) {
	const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
	const [question, setQuestion] = useState<Question>(() => {
		const asked = params.get('tab')
		return asked && asked in QUESTIONS ? (asked as Question) : 'gap'
	})
	const [layer, setLayer] = useState<Layer>(QUESTIONS[question].layers[0])
	const [iso, setIso] = useState<string | null>(() => params.get('c'))
	const [outlook, setOutlook] = useState<Outlook>(() => ({
		period: PERIODS.find((p) => p === Number(params.get('year'))) ?? 2050,
		high: params.get('high') === '1'
	}))

	// The address carries the view, so a link or an embed opens on it.
	useEffect(() => {
		const url = new URL(window.location.href)
		url.searchParams.set('tab', question)
		url.searchParams.set('year', String(outlook.period))
		if (outlook.high) url.searchParams.set('high', '1')
		else url.searchParams.delete('high')
		if (iso) url.searchParams.set('c', iso)
		else url.searchParams.delete('c')
		window.history.replaceState(null, '', url)
	}, [question, outlook, iso])

	const scored = useMemo(() => scoreCountries(data.countries, weights), [data, weights])
	const gaps = useMemo(() => fundingGaps(scored, { period: 2050, high: false }), [scored])
	const cuts = useMemo(() => new Map([...data.funders].flatMap(([iso, f]) => { const x = cutExposure(f); return x ? [[iso, x] as const] : [] })), [data])
	const exposed = useMemo(() => exposedAndUnderfunded(scored), [scored])
	const history = useMemo(() => new Map(data.financeHistory.map((h) => [h.iso, h.adaptation])), [data])
	const channels = useMemo(() => new Map([...data.funders.values()].map((f) => [f.iso, f.channels])), [data])
	// Open on a country where there is money to look into.
	const growing = ranked(scored, 'worse', outlook).rows.slice(0, 10)
	const first = question === 'outlook' ? growing[0] : exposed.rows.find((c) => c.adapt_fin! >= 1)
	const selected = scored.find((c) => c.iso === iso) ?? first ?? exposed.rows[0] ?? scored[0] ?? null

	const open = (next: Question) => {
		setQuestion(next)
		setLayer(QUESTIONS[next].layers[0])
	}

	const map = <MapPanel layers={[...QUESTIONS[question].layers]} layer={layer} onLayer={setLayer} outlines={data.outlines} scored={scored} exposed={exposed} channels={channels} events={data.events} predictions={data.predictions} gaps={gaps} cuts={cuts} dark={dark} selected={selected?.iso ?? null} outlook={outlook} onOutlook={setOutlook} onSelect={setIso} />
	const picking = { selected: selected?.iso ?? null, onSelect: setIso }
	const list =
		question === 'exposed' ? (
			<ExposedList {...picking} exposed={exposed} history={history} predictions={data.predictions} actions={<Weights weights={weights} onChange={setWeights} />} />
		) : question === 'gap' ? (
			<GapList {...picking} scored={scored} gaps={gaps} cuts={cuts} />
		) : question === 'money' && layer === 'arrival' ? (
			<ArrivalList {...picking} scored={scored} predictions={data.predictions} />
		) : question === 'money' ? (
			<MoneyList {...picking} scored={scored} funders={data.funders} />
		) : (
			<OutlookList {...picking} scored={scored} layer={layer} outlook={outlook} />
		)

	if (view === 'map') return <Box className="embed" p="2">{map}</Box>
	if (view === 'list') return <Box p="2">{list}</Box>

	const byName = [...scored].sort((a, b) => a.name.localeCompare(b.name))
	const share = Object.fromEntries(channelShares(data.funders).map((r) => [r.key, r.value]))
	const worst = exposed.rows[0]
	const short = growing.filter((c) => c.adapt_pc != null && c.adapt_pc < exposed.median).length
	const gapRows = [...gaps.values()].filter((g) => ['LIC', 'LMC'].includes(scored.find((c) => c.iso === g.iso)?.income ?? ''))
	const fewer = gapRows.filter((g) => g.verdict === 'less')
	const answers: Record<Question, string> = {
		gap: `Against countries of similar need, ${fewer.length} low and lower-middle income countries get less than half as much money per person, on every measure of need: together about US$ ${(fewer.reduce((sum, g) => sum + g.short, 0) / 1000).toFixed(1)} billion a year short. ${gapRows.filter((g) => g.verdict === 'more').length} get more than twice as much.`,
		exposed: worst
			? `Half of the ${exposed.rows.length} most exposed poorer countries get less than ${perHead(exposed.median)} of adaptation money per person a year.`
			: 'Give a climate factor some weight to see who is exposed.',
		money: `Recipient governments get ${percent((share.government ?? 0) / 100)} of adaptation money first. Local NGOs get ${(share.local_ngo ?? 0).toFixed(1)}%.`,
		outlook: `By ${outlook.period}, climate and population pressure is greatest in ${growing.slice(0, 3).map(shortName).join(', ')}. ${short} of the top ${growing.length} get less than ${perHead(exposed.median)} of adaptation money per person a year.`
	}

	return (
		<Stack maxW="1440px" mx="auto" p={{ base: '4', md: '8' }} gap="8">
			<Stack gap="2">
				<Heading size="2xl">Who is exposed to climate change, and who gets the money?</Heading>
				<Text color="fg.muted">A prototype built from published climate and population projections and open data on aid commitments.</Text>
			</Stack>

			<Stack gap="4">
				<Tabs.Root value={question} onValueChange={(e) => open(e.value as Question)} variant="line">
					<Tabs.List overflowX="auto" overflowY="hidden">
						{Object.entries(QUESTIONS).map(([key, q]) => (
							<Tabs.Trigger key={key} value={key} flexShrink={0}>{q.label}</Tabs.Trigger>
						))}
					</Tabs.List>
				</Tabs.Root>
				<Flex gap="4" wrap="wrap" justify="space-between" align="center">
					<Text textStyle="lg">{answers[question]}</Text>
					<NativeSelect.Root size="sm" w={{ base: 'full', md: '64' }} flexShrink={0}>
						<NativeSelect.Field aria-label="Country" value={selected?.iso ?? ''} onChange={(e) => setIso(e.currentTarget.value)}>
							{byName.map((c) => (
								<option key={c.iso} value={c.iso}>{c.name}</option>
							))}
						</NativeSelect.Field>
						<NativeSelect.Indicator />
					</NativeSelect.Root>
				</Flex>

				<Grid templateColumns={{ base: 'minmax(0, 1fr)', xl: 'minmax(0, 2fr) minmax(0, 1fr)' }} gap="4" alignItems="start">
					<Stack gap="4" minW={0}>
						{map}
						{list}
					</Stack>
					{selected && (
						<Box position={{ xl: 'sticky' }} top="4" maxH={{ xl: 'calc(100vh - 32px)' }} overflowY="auto" minW={0}>
							<CountryPanel key={question} tab={QUESTIONS[question].card} country={selected} points={data.series.get(selected.iso) ?? []} warming={data.warming.get(selected.iso)} events={data.events} outlook={outlook} briefing={data.briefings.get(selected.iso)} history={history.get(selected.iso)} funder={data.funders.get(selected.iso)} gcf={data.gcf.get(selected.iso)} predictions={data.predictions} recent={data.recent.get(selected.iso)} gap={gaps.get(selected.iso)} cut={cuts.get(selected.iso)} />
						</Box>
					)}
				</Grid>
			</Stack>

			<Method data={data} />
		</Stack>
	)
}

function Method({ data }: { data: Data }) {
	return (
		<Accordion.Root collapsible variant="enclosed" bg="bg.panel" borderRadius="xl">
			<Accordion.Item value="method">
				<Accordion.ItemTrigger>
					<Heading size="sm" flex="1">How this is worked out, and how far to trust it</Heading>
					<Accordion.ItemIndicator />
				</Accordion.ItemTrigger>
				<Accordion.ItemContent>
					<Accordion.ItemBody>
						<Stack gap="4">
							<Text>Exposure is climate only: warming by 2050 (the CMIP6 models' middle scenario, in units of the country's usual yearly swing in temperature), drought, water stress, river floods, rainfall variability and land below 5 m. Each becomes a 0 to 1 percentile and the score is their weighted mean; a missing one is skipped. Income, population and money are not part of it.</Text>
							<Text>The weights are a choice. Treat the order as a place to start looking, not a verdict.</Text>
							<Text>Money is what funders committed to adaptation, 2020-2024, averaged per year. Bilateral activities marked for adaptation count in full, so figures run higher than what donors report to the UN climate convention. Politics, sanctions and conflict explain much of who gets little.</Text>
							<Text>Funder forecast: two models averaged (a logistic regression and boosted decision trees) on 18 signals, among them where a funder already works, whether it is expanding, which funders tend to show up together and what it does in similar countries. Trained on the years to 2021 and tested on 2022-2024 over {data.predictions.test.pairs.toLocaleString('en')} funder and country pairs, of which {data.predictions.test.arrived} happened. Ranking score {data.predictions.test.auc} against {data.predictions.test.auc_rule} for the best simple rule (0.5 is a coin toss). Of the three funders it named per country, {percent(data.predictions.test.top3)} arrived, against {percent(data.predictions.test.top3_rule)} for that rule, so it is a lead to check, not a promise. A rough early check against activities published to IATI since 2025 (29 funders, matched on words in the title) does not confirm that lead: named funders showed up in 7.3% of cases against 3.5% for any pair, while the simple rule "funds much of the region" reached 8.3%, a difference within chance.</Text>
							<Text>Funding against need: for each of five measures of need (climate exposure, pressure by 2050, INFORM risk and INFORM hazard in 2050, and undernourishment) a country's adaptation money per person is set against the median of the 12 countries nearest to it in need. The median across the measures gives the figure shown; a country counts as getting less (or more) only if it gets under half (over twice) of what similar countries get on every measure. This says who is out of line with equally needy countries, not what is fair: none of the measures counts sea-level rise or cyclones, and countries that pay for their own adaptation, such as India and China, show as getting little. Money is commitments, loans included. High-income countries are left out. The aid-cut layer applies each of the five donors that made 95.7% of the fall in aid in 2025 (United States, Germany, France, United Kingdom, Japan; OECD preliminary data, April 2026) to the share of a country's adaptation money it gives: an illustration of exposure, not a forecast.</Text>
							<Text>Where it gets worse: the mean of five pressures on fixed scales, so the map changes with the period. Added days of dangerous heat (days over 35°C, or with a heat index over 35°C where that rises more; 60 counts as full), longer dry spells (20 days), heavier five-day downpours (30%), water stress (5 of 5) and population growth (doubling). A fall counts as nothing. The weights and scales are a choice. Climate figures are the median of the CMIP6 models (SSP2-4.5, or SSP5-8.5 for high emissions) over the years around the date, water stress is WRI Aqueduct 4.0, and population projections end in 2050. Floods from rivers and the sea, crop yields, conflict and incomes are not in it. Next to it stands INFORM Climate Change (European Commission, CC BY 4.0), which does count conflict and the ability to cope. The list also shows VIEWS forecasts of armed violence for the next year (Uppsala University and PRIO, CC BY-SA 4.0): the chance of at least 25 battle deaths in a month. Against INFORM, for 2050 the two orders agree only weakly, so the list marks the countries both put in their top 10. A national average hides differences inside a country.</Text>
							<Text textStyle="xs" color="fg.muted">Sources: ERA5 country averages 1981-2025 via the World Bank Climate Change Knowledge Portal (CC BY 4.0), World Bank (CC BY 4.0), Our World in Data CO₂ (CC BY 4.0), OCHA Financial Tracking Service (2026 plans), OECD climate-related development finance (commitments 2020-2024: bilateral marked activities counted in full, plus the climate components of development banks and other providers; trends from 2013, as reporting before that is incomplete), GDACS (disaster alerts), CMIP6 projections and World Bank population projections to 2050 (CC BY 4.0), WRI Aqueduct 4.0 (water, drought and flood risk, CC BY 4.0), UNHCR Refugee Data Finder (displacement, CC BY 4.0), Natural Earth. Base map © OpenStreetMap contributors, served by OpenFreeMap.</Text>
						</Stack>
					</Accordion.ItemBody>
				</Accordion.ItemContent>
			</Accordion.Item>
		</Accordion.Root>
	)
}
