import type { FeatureCollection } from 'geojson'
import { type ExpressionSpecification, type GeoJSONSource, Map as MapLibre, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import { type ClimateEvent, EVENT_TYPES } from './data'

setWorkerUrl(workerUrl)

const NO_SCORE = '#9ca3af'

export interface Place {
	iso: string
	lon: number
	lat: number
	/** Colour position, 0 to 1. */
	color: string
	/** Hotspot strength, 0 to 1. */
	heat: number
	tip: string
}

interface Props {
	outlines: FeatureCollection
	places: Place[]
	hotspots: boolean
	/** Events to mark, or none. */
	events: ClimateEvent[]
	dark: boolean
	selected: string | null
	onSelect: (iso: string) => void
}

function points(places: Place[]): FeatureCollection {
	return {
		type: 'FeatureCollection',
		features: places.map((p) => ({ type: 'Feature', properties: { iso: p.iso, heat: p.heat }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }))
	}
}

/** Countries too small to have an outline are drawn as dots at their capital. */
function dots(outlines: FeatureCollection, places: Place[]) {
	const drawn = new Set(outlines.features.map((f) => f.properties?.iso))
	return points(places.filter((p) => !drawn.has(p.iso)))
}

function fill(places: Place[]): ExpressionSpecification | string {
	if (!places.length) return NO_SCORE
	const pairs = places.flatMap((p) => [p.iso, p.color])
	return ['match', ['get', 'iso'], ...pairs, NO_SCORE] as unknown as ExpressionSpecification
}

function eventPoints(events: ClimateEvent[]): FeatureCollection {
	return {
		type: 'FeatureCollection',
		features: events.map((e) => ({
			type: 'Feature',
			properties: { tip: `${EVENT_TYPES[e.type].label}, ${e.level} alert, ${e.date}: ${e.name}`, color: EVENT_TYPES[e.type].color, size: e.level === 'Red' ? 6 : 4 },
			geometry: { type: 'Point', coordinates: [e.lon, e.lat] }
		}))
	}
}

export function MapView({ outlines, places, hotspots, events, dark, selected, onSelect }: Props) {
	const node = useRef<HTMLDivElement>(null)
	const map = useRef<MapLibre | null>(null)
	const latest = useRef({ places, onSelect, events })
	latest.current = { places, onSelect, events }
	const [ready, setReady] = useState(false)

	useEffect(() => {
		const m = new MapLibre({
			container: node.current!,
			style: `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`,
			center: [15, 15],
			zoom: 1.2,
			minZoom: 0.6,
			maxZoom: 7,
			dragRotate: false,
			renderWorldCopies: false,
			cooperativeGestures: true
		})
		map.current = m
		m.addControl(new NavigationControl({ showCompass: false }), 'top-right')
		const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 8 })

		m.once('style.load', () => {
			// Keep place names above the colours.
			const labels = m.getStyle().layers.find((l) => l.type === 'symbol')?.id
			m.addSource('countries', { type: 'geojson', data: outlines })
			m.addSource('dots', { type: 'geojson', data: dots(outlines, latest.current.places) })
			m.addLayer({ id: 'fill', type: 'fill', source: 'countries', paint: { 'fill-opacity': 0.75, 'fill-color': NO_SCORE } }, labels)
			m.addLayer({ id: 'line', type: 'line', source: 'countries', paint: { 'line-color': dark ? '#0d1117' : '#ffffff', 'line-width': 0.6 } }, labels)
			m.addLayer({ id: 'selected', type: 'line', source: 'countries', filter: ['==', ['get', 'iso'], ''], paint: { 'line-color': '#2563eb', 'line-width': 2.5 } }, labels)
			m.addLayer({ id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-radius': 4, 'circle-color': NO_SCORE, 'circle-stroke-width': 1, 'circle-stroke-color': dark ? '#e6edf3' : '#1f2328' } })

			m.addSource('heat', { type: 'geojson', data: points(latest.current.places) })
			// One soft glow per country. A density heatmap would add neighbours up and make island clusters look hottest.
			m.addLayer({
				id: 'heat',
				type: 'circle',
				source: 'heat',
				filter: ['>', ['get', 'heat'], 0],
				paint: {
					'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 0, ['+', 4, ['*', 12, ['get', 'heat']]], 6, ['+', 30, ['*', 110, ['get', 'heat']]]],
					'circle-color': ['interpolate', ['linear'], ['get', 'heat'], 0, '#facc15', 0.5, '#f97316', 1, '#ef4444'],
					'circle-opacity': ['interpolate', ['linear'], ['get', 'heat'], 0, 0, 0.15, 0.45, 1, 0.95],
					'circle-blur': 0.8
				}
			}, labels)

			m.addSource('events', { type: 'geojson', data: eventPoints(latest.current.events) })
			m.addLayer({ id: 'events', type: 'circle', source: 'events', paint: { 'circle-radius': ['get', 'size'], 'circle-color': ['get', 'color'], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#ffffff' } })
			m.on('mousemove', 'events', (e) => popup.setLngLat(e.lngLat).setText(e.features?.[0]?.properties.tip as string).addTo(m))
			m.on('mouseleave', 'events', () => popup.remove())

			for (const layer of ['fill', 'dots']) {
				m.on('mousemove', layer, (e) => {
					const properties = e.features?.[0]?.properties
					const place = latest.current.places.find((p) => p.iso === properties?.iso)
					m.getCanvas().style.cursor = place ? 'pointer' : ''
					const text = place?.tip ?? `${properties?.name ?? ''}: no score`
					popup.setLngLat(e.lngLat).setText(text).addTo(m)
				})
				m.on('mouseleave', layer, () => {
					m.getCanvas().style.cursor = ''
					popup.remove()
				})
				m.on('click', layer, (e) => {
					const iso = e.features?.[0]?.properties.iso as string
					if (latest.current.places.some((p) => p.iso === iso)) latest.current.onSelect(iso)
				})
			}
			setReady(true)
		})

		return () => {
			setReady(false)
			m.remove()
		}
	}, [dark, outlines])

	useEffect(() => {
		const m = map.current
		if (!m || !ready) return
		m.setPaintProperty('fill', 'fill-color', fill(places))
		m.setPaintProperty('dots', 'circle-color', fill(places))
		m.getSource<GeoJSONSource>('dots')?.setData(dots(outlines, places))
		m.getSource<GeoJSONSource>('heat')?.setData(points(places))
	}, [places, ready, outlines])

	useEffect(() => {
		if (ready) map.current?.getSource<GeoJSONSource>('events')?.setData(eventPoints(events))
	}, [events, ready])

	useEffect(() => {
		if (!ready) return
		map.current?.setLayoutProperty('heat', 'visibility', hotspots ? 'visible' : 'none')
		map.current?.setPaintProperty('fill', 'fill-opacity', hotspots ? 0.45 : 0.75)
	}, [hotspots, ready])

	useEffect(() => {
		if (ready) map.current?.setFilter('selected', ['==', ['get', 'iso'], selected ?? ''])
	}, [selected, ready])

	return <div ref={node} className="map" role="region" aria-label="World map of countries" />
}
