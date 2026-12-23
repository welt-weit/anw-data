import { Card, Grid, Text } from '@chakra-ui/react'
import { HotspotYears, PastYears } from './Charts'
import type { PastYear, YearStats } from './hotspots'
import { Panel } from './Panel'
import { perHead } from './score'

function Figure({ value, label }: { value: string; label: string }) {
	return (
		<Card.Root borderRadius="xl" shadow="xs" minW={0}>
			<Card.Body gap="1" p={{ base: '4', md: '5' }}>
				<Text textStyle="3xl" fontWeight="bold" fontVariantNumeric="tabular-nums">{value}</Text>
				<Text textStyle="sm" color="fg.muted">{label}</Text>
			</Card.Body>
		</Card.Root>
	)
}

const row = (children: React.ReactNode) => (
	<Grid templateColumns={{ base: 'minmax(0, 1fr)', md: 'repeat(3, minmax(0, 1fr))' }} gap="4">{children}</Grid>
)

/** The year on the map in three numbers: ahead, hotspots against money held flat; back, the exposed group's actual money. */
export function Figures({ now, past, bar }: { now: YearStats; past: PastYear | null; bar: number }) {
	if (past) {
		return row(
			<>
				<Figure value={String(past.rows.length)} label="most exposed poorer countries" />
				<Figure value={String(past.under)} label={`of them got under half the middle money in ${past.year}`} />
				<Figure value={`${perHead(past.median)} a year`} label="the middle one's adaptation money per person" />
			</>
		)
	}
	const people = now.people >= 1000 ? `${(now.people / 1000).toFixed(1)} billion` : `${Math.round(now.people)} million`
	return row(
		<>
			<Figure value={String(now.hotspots)} label={`hotspots in ${now.period}, with pressure of ${Math.round(bar * 100)} of 100 or more`} />
			<Figure value={String(now.under)} label="of them get under half the middle money per person" />
			<Figure value={people} label="people live in those countries" />
		</>
	)
}

export function Timeline({ stats, years, when }: { stats: YearStats[]; years: PastYear[]; when: number }) {
	return when < 2030 ? (
		<Panel title="The most exposed countries, 2012-2024" note="How many got under half the group's middle money each year.">
			<PastYears years={years} year={when} />
		</Panel>
	) : (
		<Panel title="Hotspots by year" note="Pressure grows; money is held at its 2020-24 level. Press play on the map to watch it.">
			<HotspotYears stats={stats} period={when} />
		</Panel>
	)
}
