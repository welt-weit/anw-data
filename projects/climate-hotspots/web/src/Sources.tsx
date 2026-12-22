import { Link, List, Stack, Text } from '@chakra-ui/react'

interface Source {
	name: string
	href: string
	by: string
	used: string
	licence: string
}

/** Every source whose data ships in the build. Keep in step with the README's table. */
const ALWAYS: Source[] = [
	{ name: 'World Bank Climate Change Knowledge Portal', href: 'https://climateknowledgeportal.worldbank.org', by: 'World Bank Group', used: 'ERA5 temperature and rainfall 1981-2025; CMIP6 projections to 2100', licence: 'CC BY 4.0. Contains modified Copernicus Climate Change Service information (ERA5).' },
	{ name: 'World Bank Open Data', href: 'https://data.worldbank.org', by: 'World Bank Group', used: 'population and projections to 2050, income groups, development indicators', licence: 'CC BY 4.0' },
	{ name: 'Our World in Data, CO₂ and greenhouse gas emissions', href: 'https://github.com/owid/co2-data', by: 'Our World in Data', used: 'emissions per person and cumulative share', licence: 'CC BY 4.0' },
	{ name: 'OECD, climate-related development finance (Creditor Reporting System)', href: 'https://data-explorer.oecd.org', by: 'OECD', used: 'adaptation, climate and development-bank commitments 2020-2024, by funder, sector and channel', licence: "Used with credit under the OECD's terms of use. The OECD does not endorse this work." },
	{ name: 'WRI Aqueduct 4.0', href: 'https://www.wri.org/aqueduct', by: 'World Resources Institute', used: 'water stress, drought and river flood risk to 2080', licence: 'CC BY 4.0' },
	{ name: 'INFORM Climate Change', href: 'https://zenodo.org/records/14537485', by: 'European Commission Joint Research Centre', used: 'crisis risk and hazard, now and 2050', licence: 'CC BY 4.0' },
	{ name: 'VIEWS conflict forecasts', href: 'https://viewsforecasting.org', by: 'Uppsala University and PRIO', used: 'chance of armed violence in the next 12 months', licence: 'CC BY-SA 4.0. Share-alike: the file data/conflict.json, and anything derived from it, stays under CC BY-SA 4.0.' },
	{ name: 'UNHCR Refugee Data Finder', href: 'https://www.unhcr.org/refugee-statistics', by: 'UNHCR', used: 'people displaced, fled and hosted', licence: 'CC BY 4.0' },
	{ name: 'OCHA Financial Tracking Service', href: 'https://fts.unocha.org', by: 'UN OCHA', used: 'humanitarian funding coverage, 2026 plans', licence: 'Used with attribution' },
	{ name: 'Natural Earth', href: 'https://www.naturalearthdata.com', by: 'Natural Earth', used: 'country outlines', licence: 'Public domain' },
	{ name: 'OpenStreetMap, served by OpenFreeMap', href: 'https://www.openstreetmap.org/copyright', by: 'OpenStreetMap contributors', used: 'base map', licence: 'ODbL' }
]

/** Shown only when the build ships the file, so the page never credits data it does not carry. */
const OPTIONAL: Record<'events' | 'gcf' | 'recent', Source> = {
	events: { name: 'GDACS', href: 'https://www.gdacs.org', by: 'EC Joint Research Centre and UN OCHA', used: 'disaster alerts', licence: 'See the GDACS terms' },
	gcf: { name: 'Green Climate Fund', href: 'https://www.greenclimate.fund', by: 'Green Climate Fund', used: 'approved projects and money', licence: 'Non-commercial reuse only' },
	recent: { name: 'IATI, via d-portal', href: 'https://d-portal.org', by: 'the publishing organisations', used: 'recent activities since 2025', licence: 'Differs by publisher' }
}

export function Sources({ has }: { has: Partial<Record<keyof typeof OPTIONAL, boolean>> }) {
	const sources = [...ALWAYS, ...(Object.keys(OPTIONAL) as (keyof typeof OPTIONAL)[]).filter((k) => has[k]).map((k) => OPTIONAL[k])]
	return (
		<Stack gap="4">
			<Text>This page combines and recalculates the sources below. Scores, comparisons and projections are ours, not theirs, and the sources do not endorse them. Climate projections are the median of the CMIP6 models. Figures are rounded.</Text>
			<List.Root gap="2" textStyle="sm" listStyle="none" ms="0">
				{sources.map((s) => (
					<List.Item key={s.name}>
						<Link href={s.href} target="_blank" rel="noreferrer" fontWeight="medium">{s.name}</Link>
						<Text as="span" color="fg.muted">, {s.by}: {s.used}. {s.licence.replace(/\.$/, '')}.</Text>
					</List.Item>
				))}
			</List.Root>
			<Text textStyle="xs" color="fg.muted">Base map © OpenStreetMap contributors. Country summaries marked as written by AI were generated from the figures on this page.</Text>
		</Stack>
	)
}
