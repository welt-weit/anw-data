import { Chart, useChart } from '@chakra-ui/charts'
import { CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts'
import type { SeriesPoint, WarmingPath } from './data'

/** Measured warming (ERA5) and the CMIP6 median for two scenarios, all against 1995-2014. */
export function Temperature({ points, path }: { points: SeriesPoint[]; path?: WarmingPath }) {
	const measured = points.filter((p) => p.kind === 'obs')
	const base = measured.filter((p) => p.year >= 1995 && p.year <= 2014)
	const zero = base.length ? base.reduce((sum, p) => sum + p.t, 0) / base.length : 0
	const round = (v: number) => Math.round(v * 100) / 100
	const data = Array.from({ length: 2080 - 1981 + 1 }, (_, i) => {
		const year = 1981 + i
		const seen = measured.find((p) => p.year === year)
		return { year, Measured: seen ? round(seen.t - zero) : null, Middle: path && year >= 2015 ? path.middle[year - 2015]! : null, High: path && year >= 2015 ? path.high[year - 2015]! : null }
	})
	const chart = useChart({ data, series: [{ name: 'Measured', color: 'fg.muted' }, { name: 'Middle', color: 'brand.solid' }, { name: 'High', color: 'orange.solid' }] })
	return (
		<Chart.Root chart={chart} h="220px" aspectRatio="auto">
			<ComposedChart responsive data={chart.data} margin={{ top: 8, right: 8 }}>
				<CartesianGrid vertical={false} stroke={chart.color('border.muted')} />
				<XAxis dataKey="year" type="number" domain={[1981, 2080]} ticks={[1981, 2000, 2025, 2050, 2080]} axisLine={false} tickLine={false} />
				<YAxis domain={['auto', 'auto']} width={40} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v > 0 ? '+' : ''}${v.toFixed(0)}°`} />
				<Tooltip content={<Chart.Tooltip />} />
				<Line dataKey="Measured" stroke={chart.color('fg.muted')} dot={false} strokeWidth={1.5} isAnimationActive={false} connectNulls />
				<Line dataKey="Middle" stroke={chart.color('brand.solid')} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
				<Line dataKey="High" stroke={chart.color('orange.solid')} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls />
			</ComposedChart>
		</Chart.Root>
	)
}

/** Adaptation money a year, as three-year averages so that one large loan does not read as a trend. */
export function CountryMoney({ years }: { years: { year: number; received: number }[] }) {
	const data = years.map((y) => ({ year: y.year, Received: Math.round(y.received) }))
	const chart = useChart({ data, series: [{ name: 'Received', color: 'brand.solid' }] })
	return (
		<Chart.Root chart={chart} h="200px" aspectRatio="auto">
			<ComposedChart responsive data={chart.data} margin={{ top: 8, right: 8 }}>
				<CartesianGrid vertical={false} stroke={chart.color('border.muted')} />
				<XAxis dataKey="year" axisLine={false} tickLine={false} />
				<YAxis width={56} domain={[0, 'auto']} axisLine={false} tickLine={false} tickFormatter={(v: number) => `$${v}m`} />
				<Tooltip content={<Chart.Tooltip />} />
				<Line dataKey="Received" name="Received, US$ million" stroke={chart.color('brand.solid')} strokeWidth={2.5} dot={false} isAnimationActive={false} />
			</ComposedChart>
		</Chart.Root>
	)
}
