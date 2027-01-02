'use client'

import { useEffect, useRef, useState } from 'react'
import {
  LngLatBounds,
  Map as StreetView,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type MapMouseEvent,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { osm } from '@versatiles/style'
import { Button } from '@/components/ui/button'

import type { VisitationPoint as Point } from '@/lib/visitation-map'
type Stop = { id: string; address: string }

interface StreetMapProps {
  stops: Stop[]
  points: Map<string, Point>
  onPlace: (id: string, point: Point) => void
}

export default function VisitationStreetMap({ stops, points, onPlace }: StreetMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<StreetView | null>(null)
  const [placing, setPlacing] = useState<string | null>(null)
  const [tileError, setTileError] = useState(false)
  const active = stops.find((stop) => stop.id === placing)

  useEffect(() => {
    if (!container.current) return
    if (!document.createElement('canvas').getContext('webgl2')) {
      setTileError(true)
      return
    }
    // Turbopack fingerprints the worker separately from the main map module.
    setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href)
    const view = new StreetView({
      container: container.current,
      style: osm({ theme: 'muted', urls: { base: 'https://tiles.versatiles.org' } }),
      // The TileJSON manifest supplies root-relative tile paths.
      transformRequest: (url) => ({
        url: url.startsWith('/tiles/') ? 'https://tiles.versatiles.org' + url : url,
      }),
      center: [-74.061, 40.725],
      zoom: 12,
      scrollZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: {
        compact: true,
        customAttribution: '<a href="https://nj.gov/njgin/edata/addresses/">Address data: NJOGIS</a>',
      },
    })
    map.current = view
    view.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    view.on('error', () => setTileError(true))
    const observer = new ResizeObserver(() => view.resize())
    observer.observe(container.current)
    return () => {
      observer.disconnect()
      view.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const view = map.current
    if (!view) return
    const markers: Marker[] = []
    const bounds = new LngLatBounds()
    const lines: Point[][] = []
    let previous: Point | undefined
    stops.forEach((stop, index) => {
      const point = points.get(stop.id)
      if (!point) {
        previous = undefined
        return
      }
      const position: Point = [point[1], point[0]]
      bounds.extend(position)
      if (previous) lines.push([previous, position])
      previous = position

      const label = document.createElement('button')
      label.type = 'button'
      label.textContent = String(index + 1)
      label.setAttribute('aria-label', 'Stop ' + (index + 1))
      label.className =
        'grid size-9 cursor-pointer place-items-center rounded-full border-[3px] border-white bg-[#800020] text-sm font-bold text-white shadow-md'
      const marker = new Marker({ element: label })
        .setLngLat(position)
        .setPopup(new Popup({ offset: 20 }).setText(stop.address))
        .addTo(view)
      markers.push(marker)
    })
    const drawRoute = () => {
      view.addSource('visits', {
        type: 'geojson',
        data: { type: 'MultiLineString', coordinates: lines },
      })
      view.addLayer({
        id: 'visits',
        source: 'visits',
        type: 'line',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#800020', 'line-width': 3, 'line-dasharray': [1, 2] },
      })
    }
    if (view.getStyle()?.layers.length) drawRoute()
    else view.once('style.load', drawRoute)
    if (!bounds.isEmpty()) view.fitBounds(bounds, { padding: 44, maxZoom: 15, duration: 0 })
    return () => {
      view.off('style.load', drawRoute)
      for (const marker of markers) marker.remove()
      if (view.getLayer('visits')) view.removeLayer('visits')
      if (view.getSource('visits')) view.removeSource('visits')
    }
  }, [stops, points])

  useEffect(() => {
    const view = map.current
    if (!view || !active) return
    const place = ({ lngLat }: MapMouseEvent) => {
      const { lat, lng } = lngLat.wrap()
      onPlace(active.id, [lat, lng])
      setPlacing(null)
    }
    view.on('click', place)
    return () => {
      view.off('click', place)
    }
  }, [active, onPlace])

  return (
    <div className="space-y-2">
      <div className="relative">
        <div
          ref={container}
          aria-label="Visitation street map"
          role="region"
          className="isolate h-72 overflow-hidden rounded-xl border border-line text-black sm:h-[min(38dvh,24rem)]"
        />
        {active && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="size-4 rounded-full border-2 border-white bg-[#800020] shadow-md" />
          </div>
        )}
      </div>
      {tileError && (
        <p role="alert">The street map could not load fully. You can still open the trip in Maps.</p>
      )}
      {active ? (
        <div className="space-y-2">
          <p role="status" className="text-sm">
            Click the location for {active.address}, or pan the map and use its center.
          </p>
          <Button
            size="sm"
            onClick={() => {
              const center = map.current?.getCenter().wrap()
              if (center) onPlace(active.id, [center.lat, center.lng])
              setPlacing(null)
            }}
          >
            Use map center
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPlacing(null)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {stops.map((stop, index) => (
            <Button
              key={stop.id}
              variant="outline"
              size="sm"
              disabled={tileError}
              onClick={() => setPlacing(stop.id)}
            >
              {points.has(stop.id) ? 'Move' : 'Place'} pin {index + 1}
            </Button>
          ))}
        </div>
      )}
      <p className="text-xs text-ink-3">
        Dashed lines show visit order. Open in Maps for driving directions.
      </p>
    </div>
  )
}
