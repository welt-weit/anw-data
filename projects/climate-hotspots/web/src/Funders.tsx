import { Flex, Link, Stack, Text } from '@chakra-ui/react'
import type { GcfCountry } from './data'
import type { Funder } from './merge'
import { usd } from './score'

const CHANNELS: Record<string, string> = {
	government: 'Its government',
	un: 'UN agencies',
	donor_ngo: 'NGOs from donor countries',
	intl_ngo: 'International NGOs',
	local_ngo: 'Local NGOs',
	local_private: 'Local companies and banks'
}

function List({ title, rows }: { title: string; rows: [string, string][] }) {
	return (
		<Stack gap="1">
			<Text textStyle="sm" fontWeight="bold">{title}</Text>
			{rows.map(([name, value]) => (
				<Flex key={name} justify="space-between" gap="4" textStyle="sm">
					<Text>{name}</Text>
					<Text color="fg.muted" whiteSpace="nowrap">{value}</Text>
				</Flex>
			))}
		</Stack>
	)
}

/** Who funds adaptation here, through whom, for what, and who is missing. */
function Gcf({ gcf }: { gcf: GcfCountry }) {
	return (
		<Stack gap="1">
			<List
				title="Green Climate Fund, all years"
				rows={[
					['Approved', usd(gcf.approved)],
					['Projects', String(gcf.projects)],
					['Run by a national organisation', String(gcf.national)],
					['Disbursed, one-country projects', gcf.paid_share == null ? 'none' : `${Math.round(gcf.paid_share * 100)}%`]
				]}
			/>
			{gcf.latest.map((p) => (
				<Link key={p.url} href={p.url} target="_blank" rel="noreferrer" textStyle="sm" colorPalette="brand">
					{p.name}
				</Link>
			))}
			<Text textStyle="xs" color="fg.muted">First published by the Green Climate Fund, <Link href="https://greenclimate.fund" target="_blank" rel="noreferrer">greenclimate.fund</Link>.</Text>
		</Stack>
	)
}

export function Funders({ funder, gcf }: { funder?: Funder; gcf?: GcfCountry }) {
	if (!funder) return <Text textStyle="sm" color="fg.muted">Not an aid recipient, or no figures.</Text>
	const channels = Object.entries(CHANNELS).map(([key, label]): [string, string] => [label, `${(funder.channels[key] ?? 0).toFixed(1)}%`])
	return (
		<Stack gap="6">
			<List title="Main funders, a year" rows={funder.providers.map(([name, v]) => [name, usd(v)])} />
			<List title="Delivered through" rows={channels} />
			<List title="Spent on" rows={funder.sectors.map(([name, v]) => [name, usd(v)])} />
			{gcf && <Gcf gcf={gcf} />}
			{funder.absent.length > 0 && <List title="Active nearby, little or nothing here" rows={funder.absent.map(([name, share]) => [name, `in ${share}% of the region`])} />}
			<Text textStyle="xs" color="fg.muted">Adaptation commitments 2020-2024 as reported to the OECD. The channel is who receives the money first, not who it may be passed on to.</Text>
		</Stack>
	)
}
