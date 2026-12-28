import React from 'react'
import { useTranslation } from 'react-i18next'
import { Car, UserCheck, Clock, MapPin } from 'lucide-react'

interface ClubCarpoolOption {
  inscripcio_id: string
  nom_curt: string
  cotxe_origen: string
  cotxe_hora: string
  cotxe_places_totals: number
  places_lliures: number
  cotxe_notes: string
}

interface ClubCarpoolSelectorProps {
  cotxes: ClubCarpoolOption[]
  myInscripcioId?: string | null
  eventLabel?: string
  transportTipus: 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe'
  onChangeTransportTipus: (t: 'propi' | 'ofereix_cotxe' | 'passatger' | 'pendent_cotxe') => void
  cotxeOrigen: string
  onChangeCotxeOrigen: (v: string) => void
  cotxeHora: string
  onChangeCotxeHora: (v: string) => void
  cotxePlacesTotals: number
  onChangeCotxePlacesTotals: (n: number) => void
  cotxeNotes: string
  onChangeCotxeNotes: (v: string) => void
  cotxeInscripcioId: string | null
  onChangeCotxeInscripcioId: (id: string | null) => void
}

export const ClubCarpoolSelector: React.FC<ClubCarpoolSelectorProps> = ({
  cotxes,
  myInscripcioId,
  eventLabel,
  transportTipus,
  onChangeTransportTipus,
  cotxeOrigen,
  onChangeCotxeOrigen,
  cotxeHora,
  onChangeCotxeHora,
  cotxePlacesTotals,
  onChangeCotxePlacesTotals,
  cotxeNotes,
  onChangeCotxeNotes,
  cotxeInscripcioId,
  onChangeCotxeInscripcioId
}) => {
  const { t } = useTranslation()
  const resolvedEventLabel = eventLabel ?? t('clubCarpoolSelector.defaultEventLabel')
  const buscoMode = transportTipus === 'passatger' || transportTipus === 'pendent_cotxe'
  const otherCars = cotxes.filter(c => c.inscripcio_id !== myInscripcioId)

  const selectBusco = () => {
    const firstWithSpace = otherCars.find(c => c.places_lliures > 0 || c.inscripcio_id === cotxeInscripcioId)
    if (firstWithSpace) {
      onChangeTransportTipus('passatger')
      onChangeCotxeInscripcioId(firstWithSpace.inscripcio_id)
    } else {
      onChangeTransportTipus('pendent_cotxe')
      onChangeCotxeInscripcioId(null)
    }
  }

  return (
    <div className="space-y-2.5">
      <span className="block text-xs font-extrabold text-text-secondary">{t('clubCarpoolSelector.question')}</span>

      <div className="grid grid-cols-3 gap-1.5 text-[11px] font-extrabold">
        <button
          type="button"
          onClick={() => onChangeTransportTipus('propi')}
          className={`py-2.5 px-2 rounded-xl border-2 transition flex items-center justify-center gap-1 ${
            transportTipus === 'propi'
              ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
              : 'border-border bg-bg-surface text-text-secondary hover:border-slate-400'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{t('clubCarpoolSelector.modeOwn')}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeTransportTipus('ofereix_cotxe')}
          className={`py-2.5 px-2 rounded-xl border-2 transition flex items-center justify-center gap-1 ${
            transportTipus === 'ofereix_cotxe'
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
              : 'border-border bg-bg-surface text-text-secondary hover:border-emerald-400'
          }`}
        >
          <Car className="w-3.5 h-3.5 shrink-0" />
          <span>{t('clubCarpoolSelector.modeOffer')}</span>
        </button>

        <button
          type="button"
          onClick={selectBusco}
          className={`py-2.5 px-2 rounded-xl border-2 transition flex items-center justify-center gap-1 ${
            buscoMode
              ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
              : 'border-border bg-bg-surface text-text-secondary hover:border-indigo-400'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{t('clubCarpoolSelector.modeSeek')}</span>
        </button>
      </div>

      {/* Subpanel: Poso el meu cotxe */}
      {transportTipus === 'ofereix_cotxe' && (
        <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2">
              <label htmlFor="club-carpool-selector-club-carpool-selector-origin-lab" className="block text-[11px] font-bold text-emerald-950 mb-1">{t('clubCarpoolSelector.originLabel')}</label>
              <div className="relative">
                <MapPin className="w-3.5 h-3.5 text-emerald-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input id="club-carpool-selector-club-carpool-selector-origin-lab"
                  type="text"
                  required
                  value={cotxeOrigen}
                  onChange={e => onChangeCotxeOrigen(e.target.value)}
                  placeholder={t('clubCarpoolSelector.originPlaceholder')}
                  className="w-full bg-white border border-emerald-300 rounded-xl pl-8 pr-3 py-1.5 font-semibold text-slate-900"
                />
              </div>
            </div>
            <div>
              <label htmlFor="club-carpool-selector-club-carpool-selector-seats-labe" className="block text-[11px] font-bold text-emerald-950 mb-1">{t('clubCarpoolSelector.seatsLabel')}</label>
              <select id="club-carpool-selector-club-carpool-selector-seats-labe"
                value={cotxePlacesTotals}
                onChange={e => onChangeCotxePlacesTotals(Number(e.target.value))}
                className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 font-extrabold text-slate-900"
              >
                {[1, 2, 3, 4, 5, 6].map(n => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? t('clubCarpoolSelector.seatOne') : t('clubCarpoolSelector.seatMany')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label htmlFor="club-carpool-selector-club-carpool-selector-departure-" className="block text-[11px] font-bold text-emerald-950 mb-1">{t('clubCarpoolSelector.departureTimeLabel')}</label>
              <input id="club-carpool-selector-club-carpool-selector-departure-"
                type="text"
                value={cotxeHora}
                onChange={e => onChangeCotxeHora(e.target.value)}
                placeholder={t('clubCarpoolSelector.departureTimePlaceholder')}
                className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="club-carpool-selector-club-carpool-selector-note-label" className="block text-[11px] font-bold text-emerald-950 mb-1">{t('clubCarpoolSelector.noteLabel')}</label>
              <input id="club-carpool-selector-club-carpool-selector-note-label"
                type="text"
                value={cotxeNotes}
                onChange={e => onChangeCotxeNotes(e.target.value)}
                placeholder={t('clubCarpoolSelector.offerNotePlaceholder')}
                className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 text-slate-900"
              />
            </div>
          </div>
        </div>
      )}

      {/* Subpanel: Busco plaça en un cotxe o Pendent */}
      {buscoMode && (
        <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5 text-xs">
          <p className="text-[11px] font-bold text-indigo-950">
            {t('clubCarpoolSelector.availableCarsIntro', { event: resolvedEventLabel })}
          </p>

          {otherCars.length === 0 ? (
            <p className="text-[11px] text-indigo-700 italic">
              {t('clubCarpoolSelector.noCarsYet')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {otherCars.map(car => {
                const isMineCurrently = cotxeInscripcioId === car.inscripcio_id && transportTipus === 'passatger'
                const disabled = car.places_lliures <= 0 && !isMineCurrently
                return (
                  <label
                    key={car.inscripcio_id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition ${
                      disabled
                        ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                        : isMineCurrently
                        ? 'bg-white border-indigo-500 ring-1 ring-indigo-500 cursor-pointer'
                        : 'bg-white border-indigo-200 hover:border-indigo-400 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="radio"
                        name="club_selected_car"
                        disabled={disabled}
                        checked={isMineCurrently}
                        onChange={() => {
                          onChangeTransportTipus('passatger')
                          onChangeCotxeInscripcioId(car.inscripcio_id)
                        }}
                        className="accent-indigo-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-extrabold text-slate-900 truncate">
                          {t('clubCarpoolSelector.carTitle', { name: car.nom_curt, origin: car.cotxe_origen })}
                        </p>
                        {(car.cotxe_hora || car.cotxe_notes) && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {[car.cotxe_hora ? t('clubCarpoolSelector.departsAt', { time: car.cotxe_hora }) : '', car.cotxe_notes]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-black shrink-0 ${
                        disabled ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {disabled
                        ? t('clubCarpoolSelector.full')
                        : t('clubCarpoolSelector.freeSeats', { free: car.places_lliures, total: car.cotxe_places_totals })}
                    </span>
                  </label>
                )
              })}
            </div>
          )}

          <div
            className={`rounded-xl border transition ${
              transportTipus === 'pendent_cotxe'
                ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400'
                : 'bg-amber-50/70 border-amber-200 hover:border-amber-300'
            }`}
          >
            <label className="flex items-center gap-2 p-2.5 cursor-pointer">
              <input
                type="radio"
                name="club_selected_car"
                checked={transportTipus === 'pendent_cotxe'}
                onChange={() => {
                  onChangeTransportTipus('pendent_cotxe')
                  onChangeCotxeInscripcioId(null)
                }}
                className="accent-amber-600 shrink-0"
              />
              <div>
                <span className="font-extrabold text-amber-950 block">{t('clubCarpoolSelector.pendingTitle')}</span>
                <span className="text-[11px] text-amber-800">
                  {t('clubCarpoolSelector.pendingDesc')}
                </span>
              </div>
            </label>

            {transportTipus === 'pendent_cotxe' && (
              <div className="px-3 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-amber-200/70">
                <div>
                  <label htmlFor="club-carpool-selector-club-carpool-selector-pending-or" className="block text-[11px] font-bold text-amber-950 mb-1">
                    {t('clubCarpoolSelector.pendingOriginLabel')}
                  </label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-amber-700 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input id="club-carpool-selector-club-carpool-selector-pending-or"
                      type="text"
                      required
                      value={cotxeOrigen}
                      onChange={e => onChangeCotxeOrigen(e.target.value)}
                      placeholder={t('clubCarpoolSelector.pendingOriginPlaceholder')}
                      className="w-full bg-white border border-amber-300 rounded-xl pl-8 pr-3 py-1.5 font-semibold text-slate-900"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="club-carpool-selector-club-carpool-selector-note-label-2" className="block text-[11px] font-bold text-amber-950 mb-1">{t('clubCarpoolSelector.noteLabel')}</label>
                  <input id="club-carpool-selector-club-carpool-selector-note-label-2"
                    type="text"
                    value={cotxeNotes}
                    onChange={e => onChangeCotxeNotes(e.target.value)}
                    placeholder={t('clubCarpoolSelector.pendingNotePlaceholder')}
                    className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
