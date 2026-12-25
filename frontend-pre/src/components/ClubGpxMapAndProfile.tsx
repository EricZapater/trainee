import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { safeExternalUrl } from '../utils/url'
import { Download, ExternalLink, Map as MapIcon, Mountain, Loader2 } from 'lucide-react'
import {
  getClubModalitatGPXText,
  getPublicClubModalitatGPXText
} from '../api/clubSortides'

interface GpxPoint {
  lat: number
  lon: number
  ele: number
  distKm: number
}

interface GpxModalitatItem {
  id: string
  nom: string
  etiqueta?: string
  color_hex?: string
  distancia_km?: number
  desnivell_positiu?: number
  gpx_r2_key?: string
  gpx_url?: string
  enllac_extern?: string
}

interface ParsedTrack {
  modalitat: GpxModalitatItem
  color: string
  points: GpxPoint[]
  totalKm: number
  gainM: number
  minEle: number
  maxEle: number
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function parseGPX(xmlText: string): { points: GpxPoint[]; totalKm: number; gainM: number; minEle: number; maxEle: number } {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml')
  let nodes = Array.from(doc.getElementsByTagName('trkpt'))
  if (nodes.length === 0) {
    nodes = Array.from(doc.getElementsByTagName('rtept'))
  }

  const rawPoints: GpxPoint[] = []
  let accKm = 0
  let gain = 0
  let minEle = Infinity
  let maxEle = -Infinity
  let prevLat: number | null = null
  let prevLon: number | null = null
  let prevEle: number | null = null

  for (const pt of nodes) {
    const lat = parseFloat(pt.getAttribute('lat') || '')
    const lon = parseFloat(pt.getAttribute('lon') || '')
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue

    const eleEl = pt.getElementsByTagName('ele')[0]
    const ele = eleEl ? parseFloat(eleEl.textContent || '0') : 0
    const validEle = Number.isFinite(ele) ? ele : 0

    if (prevLat !== null && prevLon !== null) {
      accKm += haversineKm(prevLat, prevLon, lat, lon)
    }
    if (prevEle !== null && validEle > prevEle + 0.8) {
      gain += validEle - prevEle
      prevEle = validEle
    } else if (prevEle === null || validEle < prevEle - 0.8) {
      prevEle = validEle
    }

    if (validEle < minEle) minEle = validEle
    if (validEle > maxEle) maxEle = validEle

    rawPoints.push({ lat, lon, ele: validEle, distKm: accKm })
    prevLat = lat
    prevLon = lon
  }

  // Downsample suau per rendiment del gràfic SVG si té > 4000 punts
  const step = rawPoints.length > 1500 ? Math.ceil(rawPoints.length / 1500) : 1
  const sampled = step > 1 ? rawPoints.filter((_, i) => i % step === 0 || i === rawPoints.length - 1) : rawPoints

  return {
    points: sampled,
    totalKm: Math.round(accKm * 10) / 10,
    gainM: Math.round(gain),
    minEle: minEle === Infinity ? 0 : Math.round(minEle),
    maxEle: maxEle === -Infinity ? 0 : Math.round(maxEle)
  }
}

interface ClubGpxMapAndProfileProps {
  sortidaId?: string
  publicToken?: string
  isPublicMode?: boolean
  isAuthenticated?: boolean
  modalitats: GpxModalitatItem[]
  customFetchGpx?: (modalitatId: string) => Promise<string>
  emptyMessage?: string
}

export const ClubGpxMapAndProfile: React.FC<ClubGpxMapAndProfileProps> = ({
  sortidaId = '',
  publicToken = '',
  isPublicMode = false,
  isAuthenticated = true,
  modalitats,
  customFetchGpx,
  emptyMessage
}) => {
  const { t } = useTranslation()
  const startPointLabel = t('clubGpx.startPoint')
  const [rawTracks, setRawTracks] = useState<ParsedTrack[]>([])
  const [loading, setLoading] = useState(false)
  const [activeFilterId, setActiveFilterId] = useState<string>('ALL')
  const [baseLayerType, setBaseLayerType] = useState<'topo' | 'osm'>('topo')
  const [hoverInfo, setHoverInfo] = useState<{ distKm: number; ele: number; lat: number; lon: number; label: string } | null>(null)

  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const polylinesGroupRef = useRef<L.LayerGroup | null>(null)
  const hoverMarkerRef = useRef<L.CircleMarker | null>(null)

  const effectivePublic = isPublicMode && !isAuthenticated

  const modalitatsWithGpx = useMemo(
    () => (modalitats || []).filter(m => Boolean(m.gpx_r2_key || m.gpx_url)),
    [modalitats]
  )

  const tracks = useMemo(
    () => (modalitatsWithGpx.length === 0 ? [] : rawTracks),
    [modalitatsWithGpx.length, rawTracks]
  )

  // Carregar i parsejar els GPX via proxy propi del backend (zero CORS)
  useEffect(() => {
    if (modalitatsWithGpx.length === 0) {
      return
    }
    let cancelled = false
    const loadTracks = async () => {
      setLoading(true)
      try {
        const results = await Promise.all(
          modalitatsWithGpx.map(async (m, idx) => {
            try {
              const xml = customFetchGpx
                ? await customFetchGpx(m.id)
                : effectivePublic
                ? await getPublicClubModalitatGPXText(publicToken, m.id)
                : await getClubModalitatGPXText(sortidaId, m.id)
              const parsed = parseGPX(xml)
              if (parsed.points.length === 0) return null
              return {
                modalitat: m,
                color: m.color_hex || (idx === 0 ? '#ea580c' : '#10b981'),
                ...parsed
              } as ParsedTrack
            } catch {
              return null
            }
          })
        )
        if (!cancelled) {
          setRawTracks(results.filter((x): x is ParsedTrack => x !== null))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadTracks()

    return () => {
      cancelled = true
    }
  }, [sortidaId, publicToken, effectivePublic, modalitatsWithGpx, customFetchGpx])

  // Inicialitzar Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || tracks.length === 0) return

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        zoomControl: true,
        scrollWheelZoom: false
      })
      mapInstanceRef.current = map
      polylinesGroupRef.current = L.layerGroup().addTo(map)
    }

    const map = mapInstanceRef.current
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current)
    }
    const tileUrl =
      baseLayerType === 'topo'
        ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
    const tileAttr =
      baseLayerType === 'topo'
        ? '© OpenTopoMap (CC-BY-SA)'
        : '© OpenStreetMap contributors'

    tileLayerRef.current = L.tileLayer(tileUrl, { maxZoom: 17, attribution: tileAttr }).addTo(map)
  }, [tracks.length, baseLayerType])

  // Dibuixar tracks i fer fitBounds
  useEffect(() => {
    const map = mapInstanceRef.current
    const group = polylinesGroupRef.current
    if (!map || !group || tracks.length === 0) return

    group.clearLayers()
    const allBounds = L.latLngBounds([])

    tracks.forEach((tr, idx) => {
      const isDimmed = activeFilterId !== 'ALL' && tr.modalitat.id !== activeFilterId
      const latLngs: L.LatLngExpression[] = tr.points.map(p => [p.lat, p.lon])
      const line = L.polyline(latLngs, {
        color: tr.color,
        weight: isDimmed ? 2.5 : 4.5,
        opacity: isDimmed ? 0.28 : 0.92,
        dashArray: idx > 0 ? '8 5' : undefined
      }).addTo(group)

      line.bindTooltip(`${tr.modalitat.nom} (${tr.modalitat.distancia_km || tr.totalKm} km)`, { sticky: true })

      if (!isDimmed || activeFilterId === 'ALL') {
        allBounds.extend(line.getBounds())
      }

      // Marcador d'inici de la primera ruta visible
      if ((activeFilterId === 'ALL' && idx === 0) || tr.modalitat.id === activeFilterId) {
        const start = tr.points[0]
        if (start) {
          L.circleMarker([start.lat, start.lon], {
            radius: 7,
            color: '#ffffff',
            weight: 2.5,
            fillColor: '#0f172a',
            fillOpacity: 1
          })
            .bindTooltip(startPointLabel)
            .addTo(group)
        }
      }
    })

    if (allBounds.isValid()) {
      map.fitBounds(allBounds, { padding: [24, 24] })
    }
  }, [tracks, activeFilterId, startPointLabel])

  // Sincronitzar marcador de hover entre perfil SVG i mapa Leaflet
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return
    if (!hoverInfo) {
      if (hoverMarkerRef.current) {
        map.removeLayer(hoverMarkerRef.current)
        hoverMarkerRef.current = null
      }
      return
    }
    if (!hoverMarkerRef.current) {
      hoverMarkerRef.current = L.circleMarker([hoverInfo.lat, hoverInfo.lon], {
        radius: 7,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#2563eb',
        fillOpacity: 1
      }).addTo(map)
    } else {
      hoverMarkerRef.current.setLatLng([hoverInfo.lat, hoverInfo.lon])
    }
  }, [hoverInfo])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
    }
  }, [])

  // Càlcul global per al gràfic d'altimetria comparat
  const chartScale = useMemo(() => {
    const active = activeFilterId === 'ALL' ? tracks : tracks.filter(tr => tr.modalitat.id === activeFilterId)
    const pool = active.length > 0 ? active : tracks
    let maxKm = 1
    let minEle = Infinity
    let maxEle = -Infinity
    for (const tr of pool) {
      if (tr.totalKm > maxKm) maxKm = tr.totalKm
      if (tr.minEle < minEle) minEle = tr.minEle
      if (tr.maxEle > maxEle) maxEle = tr.maxEle
    }
    if (minEle === Infinity) minEle = 0
    if (maxEle <= minEle) maxEle = minEle + 100
    return { maxKm, minEle, maxEle }
  }, [tracks, activeFilterId])

  const handleProfileHover = (evt: React.MouseEvent<HTMLDivElement>) => {
    const targetTrack =
      (activeFilterId !== 'ALL' ? tracks.find(tr => tr.modalitat.id === activeFilterId) : tracks[0]) || tracks[0]
    if (!targetTrack || targetTrack.points.length === 0) return

    const rect = evt.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width))
    const targetKm = ratio * chartScale.maxKm

    // Cercar punt més proper a targetKm
    let closest = targetTrack.points[0]
    let bestDiff = Math.abs(closest.distKm - targetKm)
    for (const p of targetTrack.points) {
      const d = Math.abs(p.distKm - targetKm)
      if (d < bestDiff) {
        bestDiff = d
        closest = p
      }
    }

    setHoverInfo({
      distKm: Math.round(closest.distKm * 10) / 10,
      ele: Math.round(closest.ele),
      lat: closest.lat,
      lon: closest.lon,
      label: targetTrack.modalitat.nom
    })
  }

  const downloadGpxUrl = (modId: string) =>
    effectivePublic
      ? `/api/public/club/sortides/${publicToken}/modalitats/${modId}/gpx`
      : `/api/club/sortides/${sortidaId}/modalitats/${modId}/gpx`

  const handleDownloadCustomGpx = async (m: GpxModalitatItem) => {
    if (!customFetchGpx) return
    try {
      const xml = await customFetchGpx(m.id)
      const blob = new Blob([xml], { type: 'application/gpx+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const cleanName = m.nom.toLowerCase().trim().replace(/\s+/g, '-') || 'track'
      a.download = `${cleanName}.gpx`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      // Silenciós
    }
  }

  if (modalitats.length === 0) return null

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-text-primary flex items-center gap-2">
            <MapIcon className="w-5 h-5 text-brand-500" />
            <span>{t('clubGpx.title')}</span>
          </h3>
          <p className="text-xs text-text-muted">
            {t('clubGpx.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tracks.length > 1 && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setActiveFilterId('ALL')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  activeFilterId === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t('clubGpx.allCount', { count: tracks.length })}
              </button>
              {tracks.map(tr => (
                <button
                  key={tr.modalitat.id}
                  type="button"
                  onClick={() => setActiveFilterId(tr.modalitat.id)}
                  className={`px-2.5 py-1 rounded-lg transition flex items-center gap-1.5 ${
                    activeFilterId === tr.modalitat.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: tr.color }} />
                  <span className="truncate max-w-[110px]">{tr.modalitat.etiqueta || tr.modalitat.nom}</span>
                </button>
              ))}
            </div>
          )}

          {tracks.length > 0 && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setBaseLayerType('topo')}
                className={`px-2 py-1 rounded-lg ${
                  baseLayerType === 'topo' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t('clubGpx.layerTopo')}
              </button>
              <button
                type="button"
                onClick={() => setBaseLayerType('osm')}
                className={`px-2 py-1 rounded-lg ${
                  baseLayerType === 'osm' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {t('clubGpx.layerOsm')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mapa Leaflet + Perfil SVG */}
      {loading ? (
        <div className="h-64 rounded-2xl border border-border bg-slate-50 flex flex-col items-center justify-center gap-2 text-xs text-text-muted">
          <Loader2 className="w-7 h-7 animate-spin text-brand-500" />
          <span>{t('clubGpx.loading')}</span>
        </div>
      ) : tracks.length > 0 ? (
        <>
          <div
            ref={mapContainerRef}
            className="w-full h-72 sm:h-80 rounded-2xl border border-border overflow-hidden z-10"
          />

          {/* Perfil d'elevació comparat SVG */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                <Mountain className="w-4 h-4 text-brand-500" />
                {t('clubGpx.elevationProfile')}
              </span>
              <span className="font-mono font-bold text-indigo-800 bg-indigo-50 px-2.5 py-0.5 rounded-lg">
                {hoverInfo
                  ? t('clubGpx.hoverElevation', { label: hoverInfo.label, km: hoverInfo.distKm, ele: hoverInfo.ele })
                  : t('clubGpx.elevationRange', { min: chartScale.minEle, max: chartScale.maxEle })}
              </span>
            </div>

            <div
              className="relative h-28 cursor-crosshair select-none"
              onMouseMove={handleProfileHover}
              onMouseLeave={() => setHoverInfo(null)}
            >
              <svg viewBox="0 0 600 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
                <line x1="0" y1="25" x2="600" y2="25" stroke="#e2e8f0" strokeDasharray="3 3" />
                <line x1="0" y1="62" x2="600" y2="62" stroke="#e2e8f0" strokeDasharray="3 3" />
                <line x1="0" y1="98" x2="600" y2="98" stroke="#cbd5e1" />

                {tracks.map(tr => {
                  const isDimmed = activeFilterId !== 'ALL' && tr.modalitat.id !== activeFilterId
                  const spanEle = Math.max(10, chartScale.maxEle - chartScale.minEle)
                  const step = tr.points.length > 250 ? Math.ceil(tr.points.length / 250) : 1
                  const pts = tr.points.filter((_, i) => i % step === 0 || i === tr.points.length - 1)
                  const coords = pts.map(p => {
                    const x = (p.distKm / chartScale.maxKm) * 600
                    const y = 94 - ((p.ele - chartScale.minEle) / spanEle) * 84
                    return `${x.toFixed(1)},${y.toFixed(1)}`
                  })
                  const lineD = `M ${coords.join(' L ')}`
                  const lastX = pts.length > 0 ? ((pts[pts.length - 1].distKm / chartScale.maxKm) * 600).toFixed(1) : '600'
                  const areaD = `${lineD} L ${lastX},98 L 0,98 Z`

                  return (
                    <g key={tr.modalitat.id} opacity={isDimmed ? 0.18 : 1}>
                      <path d={areaD} fill={tr.color} fillOpacity={0.14} />
                      <path d={lineD} fill="none" stroke={tr.color} strokeWidth={2.5} strokeLinejoin="round" />
                    </g>
                  )
                })}

                {hoverInfo && (
                  <line
                    x1={(hoverInfo.distKm / chartScale.maxKm) * 600}
                    y1={0}
                    x2={(hoverInfo.distKm / chartScale.maxKm) * 600}
                    y2={98}
                    stroke="#2563eb"
                    strokeWidth={1.5}
                    strokeDasharray="3 2"
                  />
                )}
              </svg>
            </div>
          </div>
        </>
      ) : (
        <div className="p-4 rounded-2xl bg-slate-50 border border-dashed border-border text-xs text-text-muted text-center">
          {emptyMessage || (
            <>
              {t('clubGpx.emptyDefaultPrefix')}
              <code>.gpx</code>
              {t('clubGpx.emptyDefaultSuffix')}
            </>
          )}
        </div>
      )}

      {/* Botons de descàrrega de tracks .GPX i enllaços Wikiloc/Strava */}
      <div className="flex flex-wrap gap-2 pt-1">
        {modalitats.map((m, idx) => {
          const color = m.color_hex || (idx === 0 ? '#ea580c' : '#10b981')
          return (
            <div key={m.id} className="flex flex-wrap items-center gap-1.5">
              {(m.gpx_r2_key || m.gpx_url) && (
                customFetchGpx ? (
                  <button
                    type="button"
                    onClick={() => handleDownloadCustomGpx(m)}
                    className="px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 shadow-2xs transition"
                    style={{ borderColor: color, color }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>GPX · {m.nom}</span>
                  </button>
                ) : (
                  <a
                    href={downloadGpxUrl(m.id)}
                    download
                    className="px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 shadow-2xs transition"
                    style={{ borderColor: color, color }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>GPX · {m.nom}</span>
                  </a>
                )
              )}
              {safeExternalUrl(m.enllac_extern) && (
                <a
                  href={safeExternalUrl(m.enllac_extern)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-xl border border-border bg-bg-surface hover:bg-bg-hover text-xs font-bold text-text-secondary inline-flex items-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Wikiloc/Strava</span>
                </a>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
