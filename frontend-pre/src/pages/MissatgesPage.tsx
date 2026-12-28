import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { getDateLocale } from '../i18n'
import { getApiErrorMessage } from '../utils/errors'
import {
  Bell,
  Car,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  X
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  createOrGetConversa,
  getConversaMessages,
  listConverses,
  respondClubCarpoolRequest,
  searchMessagingUsers,
  sendMissatge,
  type MissatgeConversa,
  type MissatgeItem,
  type MissatgeUserSummary
} from '../api/missatges'
import { getPushDeviceStatus, subscribeCurrentDeviceToPush, type PushDeviceStatus } from '../utils/pushNotifications'

export const MissatgesPage: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const dateLocale = getDateLocale(i18n.language)
  const [searchParams, setSearchParams] = useSearchParams()

  const [converses, setConverses] = useState<MissatgeConversa[]>([])
  const [loadingConverses, setLoadingConverses] = useState(true)
  const [activeConversa, setActiveConversa] = useState<MissatgeConversa | null>(null)
  const [messages, setMessages] = useState<MissatgeItem[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [composerText, setComposerText] = useState('')
  const [sending, setSending] = useState(false)
  const [respondingEntryId, setRespondingEntryId] = useState<string | null>(null)
  const [feedbackErr, setFeedbackErr] = useState('')

  // Modal "Nou missatge"
  const [newChatOpen, setNewChatOpen] = useState(false)
  const [userSearch, setUserSearch] = useState('')
  const [directoryUsers, setDirectoryUsers] = useState<MissatgeUserSummary[]>([])
  const [loadingDirectory, setLoadingDirectory] = useState(false)

  // Push status banner
  const [pushStatus, setPushStatus] = useState<PushDeviceStatus | null>(null)
  const [activatingPush, setActivatingPush] = useState(false)

  const bottomRef = useRef<HTMLDivElement | null>(null)

  const scrollToBottom = () => {
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60)
  }

  const refreshPushStatus = async () => {
    const s = await getPushDeviceStatus()
    setPushStatus(s)
  }

  const openReqIdRef = useRef(0)
  const pollInFlightRef = useRef(false)
  const activeConvIdRef = useRef<string | null>(null)
  const initialLoadedRef = useRef(false)

  useEffect(() => {
    activeConvIdRef.current = activeConversa?.id ?? null
  }, [activeConversa?.id])

  const openConversa = useCallback(async (convId: string, scroll = true) => {
    const reqId = ++openReqIdRef.current
    setLoadingMessages(true)
    setFeedbackErr('')
    try {
      const data = await getConversaMessages(convId)
      if (reqId !== openReqIdRef.current) return
      setActiveConversa(data.conversa)
      setMessages(data.missatges || [])
      setConverses(prev =>
        prev.map(c => (c.id === convId ? { ...c, no_llegits: 0 } : c))
      )
      setSearchParams({ conversa: convId }, { replace: true })
      if (scroll) scrollToBottom()
    } catch (err: unknown) {
      if (reqId !== openReqIdRef.current) return
      setFeedbackErr(getApiErrorMessage(err, t('messages.openError')))
    } finally {
      if (reqId === openReqIdRef.current) setLoadingMessages(false)
    }
  }, [setSearchParams, t])

  useEffect(() => {
    if (initialLoadedRef.current) return
    initialLoadedRef.current = true
    let cancelled = false
    const targetUserId = searchParams.get('to')
    const targetConvId = searchParams.get('conversa')
    const run = async () => {
      try {
        let initialConvId = targetConvId
        if (targetUserId && targetUserId !== user?.id) {
          const created = await createOrGetConversa(targetUserId)
          initialConvId = created.id
        }

        const list = await listConverses()
        if (cancelled) return
        setConverses(list)

        if (initialConvId) {
          await openConversa(initialConvId, true)
        } else if (list.length > 0 && window.innerWidth >= 1024) {
          await openConversa(list[0].id, false)
        }
      } catch (err: unknown) {
        if (!cancelled) setFeedbackErr(getApiErrorMessage(err, t('messages.loadError')))
      } finally {
        if (!cancelled) setLoadingConverses(false)
      }
    }
    void run()
    void refreshPushStatus()
    return () => {
      cancelled = true
    }
  }, [openConversa, searchParams, t, user?.id])

  // Polling lleuger cada 10s (pausat en pestanyes ocultes i sense solapament)
  useEffect(() => {
    const runPoll = async () => {
      if (document.visibilityState === 'hidden' || pollInFlightRef.current) return
      pollInFlightRef.current = true
      const polledConvId = activeConvIdRef.current
      try {
        const list = await listConverses()
        setConverses(list)
        if (polledConvId) {
          const data = await getConversaMessages(polledConvId)
          if (activeConvIdRef.current === polledConvId) {
            setMessages(data.missatges || [])
          }
        }
      } catch {
        // Silenciós
      } finally {
        pollInFlightRef.current = false
      }
    }

    const timer = window.setInterval(() => {
      void runPoll()
    }, 10000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runPoll()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [activeConversa?.id])

  useEffect(() => {
    if (!newChatOpen) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (!cancelled) setLoadingDirectory(true)
      searchMessagingUsers(userSearch)
        .then(list => {
          if (!cancelled) setDirectoryUsers(list)
        })
        .finally(() => {
          if (!cancelled) setLoadingDirectory(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [newChatOpen, userSearch])

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeConversa || !composerText.trim()) return
    setSending(true)
    setFeedbackErr('')
    try {
      const created = await sendMissatge(activeConversa.id, composerText.trim())
      setComposerText('')
      setMessages(prev => [...prev, created])
      const list = await listConverses()
      setConverses(list)
      scrollToBottom()
    } catch (err: unknown) {
      setFeedbackErr(getApiErrorMessage(err, t('messages.sendError')))
    } finally {
      setSending(false)
    }
  }

  const handleStartChatWith = async (targetUser: MissatgeUserSummary) => {
    try {
      const conv = await createOrGetConversa(targetUser.id)
      setNewChatOpen(false)
      setUserSearch('')
      const list = await listConverses()
      setConverses(list)
      await openConversa(conv.id, true)
    } catch (err: unknown) {
      setFeedbackErr(getApiErrorMessage(err, t('messages.startError')))
    }
  }

  const handleRespondCarpool = async (m: MissatgeItem, accio: 'acceptar' | 'rebutjar') => {
    if (!m.ref_event_tipus || !m.ref_event_id || !m.ref_entry_id) return
    setRespondingEntryId(m.ref_entry_id)
    setFeedbackErr('')
    try {
      await respondClubCarpoolRequest(m.ref_event_tipus, m.ref_event_id, m.ref_entry_id, accio)
      if (activeConversa) {
        const data = await getConversaMessages(activeConversa.id)
        setMessages(data.missatges || [])
        const list = await listConverses()
        setConverses(list)
        scrollToBottom()
      }
    } catch (err: unknown) {
      setFeedbackErr(getApiErrorMessage(err, t('messages.carpoolError')))
    } finally {
      setRespondingEntryId(null)
    }
  }

  const handleActivatePushQuick = async () => {
    setActivatingPush(true)
    try {
      const st = await subscribeCurrentDeviceToPush()
      setPushStatus(st)
    } catch (err: unknown) {
      setFeedbackErr(err instanceof Error ? err.message : t('messages.pushActivateError'))
    } finally {
      setActivatingPush(false)
    }
  }

  const totalUnread = useMemo(
    () => converses.reduce((acc, c) => acc + (c.no_llegits || 0), 0),
    [converses]
  )

  return (
    <div className="space-y-4 pb-10">
      {/* Header */}
      <div className="glass-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-text-primary flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-brand-500" />
            <span>{t('messages.title')}</span>
            {totalUnread > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-brand-500 text-white text-xs font-black">
                {t('messages.unreadBadge', { count: totalUnread })}
              </span>
            )}
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
            {t('messages.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewChatOpen(true)}
          className="btn-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-2 self-start sm:self-auto shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>{t('messages.newMessageBtn')}</span>
        </button>
      </div>

      {/* Prompt subtil per activar notificacions mòbil/escriptori */}
      {pushStatus && pushStatus.supported && !pushStatus.subscribed && !pushStatus.requiresIOSHomeScreen && pushStatus.permission !== 'denied' && (
        <div className="glass-card px-4 py-3 border-indigo-200 bg-indigo-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-indigo-950 font-bold">
            <Bell className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>{t('messages.pushPrompt')}</span>
          </div>
          <button
            type="button"
            disabled={activatingPush}
            onClick={() => void handleActivatePushQuick()}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shrink-0 self-start sm:self-auto"
          >
            {activatingPush ? t('messages.pushActivating') : t('messages.pushActivateBtn')}
          </button>
        </div>
      )}

      {feedbackErr && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {feedbackErr}
        </div>
      )}

      {/* Main 2-col messaging interface */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[540px]">
        {/* Left: Converses */}
        <div
          className={`lg:col-span-4 glass-card p-3 flex flex-col gap-2 ${
            activeConversa ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <p className="px-2 py-1 text-[11px] font-black uppercase tracking-wider text-text-muted">
            {t('messages.conversationsCount', { count: converses.length })}
          </p>

          {loadingConverses ? (
            <div className="p-8 text-center text-xs text-text-muted">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-brand-500" />
              {t('messages.loadingConversations')}
            </div>
          ) : converses.length === 0 ? (
            <div className="p-6 text-center text-xs text-text-muted space-y-2">
              <MessageSquare className="w-8 h-8 mx-auto text-text-muted/40" />
              <p className="font-bold text-text-primary">{t('messages.emptyConversationsTitle')}</p>
              <p>{t('messages.emptyConversationsDesc')}</p>
            </div>
          ) : (
            <div className="space-y-1.5 overflow-y-auto max-h-[520px]">
              {converses.map(c => {
                const isActive = activeConversa?.id === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => void openConversa(c.id, true)}
                    className={`w-full text-left p-3 rounded-2xl border transition flex items-start justify-between gap-2.5 ${
                      isActive
                        ? 'bg-brand-50/70 border-brand-400 shadow-2xs'
                        : 'bg-bg-surface border-border hover:bg-bg-hover'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 font-black text-xs flex items-center justify-center shrink-0">
                        {c.altre_usuari_nom.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-black text-text-primary truncate">{c.altre_usuari_nom}</p>
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[9px] font-bold uppercase">
                            {c.altre_usuari_rol}
                          </span>
                        </div>
                        <p className="text-[11px] text-text-muted truncate mt-0.5">
                          {c.ultim_missatge_cos || t('messages.conversationStarted')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[10px] text-text-muted">
                        {new Date(c.ultim_missatge_at).toLocaleDateString(dateLocale, {
                          day: '2-digit',
                          month: '2-digit'
                        })}
                      </span>
                      {c.no_llegits > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-brand-500 text-white text-[10px] font-black">
                          {c.no_llegits}
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Active Thread */}
        <div
          className={`lg:col-span-8 glass-card flex flex-col overflow-hidden ${
            activeConversa ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeConversa ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-text-muted space-y-2">
              <MessageSquare className="w-10 h-10 text-text-muted/30" />
              <p className="text-sm font-bold text-text-primary">{t('messages.selectConversationTitle')}</p>
              <p className="text-xs max-w-sm">
                {t('messages.selectConversationDesc')}
              </p>
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="px-4 py-3 border-b border-border bg-bg-surface/80 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveConversa(null)}
                    className="lg:hidden px-2 py-1 rounded-lg border border-border text-xs font-bold"
                  >
                    ←
                  </button>
                  <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 font-black text-xs flex items-center justify-center">
                    {activeConversa.altre_usuari_nom.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-black text-text-primary">{activeConversa.altre_usuari_nom}</p>
                    <p className="text-[11px] text-text-muted uppercase font-bold">{activeConversa.altre_usuari_rol}</p>
                  </div>
                </div>
              </div>

              {/* Messages list */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[460px] bg-slate-50/40">
                {loadingMessages ? (
                  <div className="p-8 text-center text-xs text-text-muted">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto text-brand-500" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="text-center text-xs text-text-muted py-10">
                    {t('messages.emptyThread')}
                  </p>
                ) : (
                  messages.map(m => {
                    const isMine = m.emissor_id === user?.id
                    const isPendingCarpool =
                      m.tipus === 'carpool_solicitud' &&
                      m.ref_estat === 'pendent' &&
                      !isMine &&
                      Boolean(m.ref_event_tipus && m.ref_event_id && m.ref_entry_id)

                    return (
                      <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-2.5 text-xs space-y-2 shadow-2xs ${
                            m.tipus !== 'normal'
                              ? 'bg-indigo-50 border border-indigo-200 text-slate-900'
                              : isMine
                              ? 'bg-brand-500 text-white'
                              : 'bg-white border border-border text-text-primary'
                          }`}
                        >
                          {m.tipus !== 'normal' && (
                            <div className="flex items-center gap-1.5 text-[11px] font-black text-indigo-800">
                              <Car className="w-3.5 h-3.5" />
                              <span>
                                {m.tipus === 'carpool_solicitud' ? t('messages.carpoolRequestTitle') : t('messages.carpoolResponseTitle')}
                              </span>
                            </div>
                          )}

                          <p className="whitespace-pre-line leading-relaxed font-medium">{m.cos}</p>

                          {/* Inline Accept / Reject for Carpool Requests */}
                          {isPendingCarpool && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={respondingEntryId === m.ref_entry_id}
                                onClick={() => void handleRespondCarpool(m, 'acceptar')}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" /> {t('messages.carpoolAccept')}
                              </button>
                              <button
                                type="button"
                                disabled={respondingEntryId === m.ref_entry_id}
                                onClick={() => void handleRespondCarpool(m, 'rebutjar')}
                                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" /> {t('messages.carpoolReject')}
                              </button>
                              <Link
                                to={`/club/cotxes?tipus=${m.ref_event_tipus}&eventId=${m.ref_event_id}`}
                                className="px-2.5 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-800 text-[11px] font-bold"
                              >
                                {t('messages.carpoolViewCar')}
                              </Link>
                            </div>
                          )}

                          {m.tipus === 'carpool_solicitud' && m.ref_estat && m.ref_estat !== 'pendent' && (
                            <div
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                                m.ref_estat === 'acceptat'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{m.ref_estat === 'acceptat' ? t('messages.carpoolAccepted') : t('messages.carpoolRejected')}</span>
                            </div>
                          )}

                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] ${
                              m.tipus === 'normal' && isMine ? 'text-white/80' : 'text-text-muted'
                            }`}
                          >
                            <span>
                              {new Date(m.created_at).toLocaleTimeString(dateLocale, {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            {isMine && m.llegit_at && <CheckCheck className="w-3.5 h-3.5" />}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form onSubmit={handleSend} className="p-3 border-t border-border bg-bg-surface flex items-center gap-2">
                <input
                  type="text"
                  value={composerText}
                  onChange={e => setComposerText(e.target.value)}
                  placeholder={t('messages.composerPlaceholder', { name: activeConversa.altre_usuari_nom })}
                  className="flex-1 bg-bg-base border border-border rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <button
                  type="submit"
                  disabled={sending || !composerText.trim()}
                  className="btn-primary px-4 py-2.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span className="hidden sm:inline">{t('messages.sendBtn')}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Modal: Nou missatge */}
      {newChatOpen && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="bg-white w-full max-w-md p-5 rounded-2xl shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-black text-text-primary">{t('messages.newChatTitle')}</h3>
              <button
                type="button"
                aria-label={t('common.close')}
                onClick={() => setNewChatOpen(false)}
                className="p-1 text-text-muted hover:text-text-primary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder={t('messages.searchUserPlaceholder')}
                className="w-full pl-9 pr-3 py-2 bg-bg-base border border-border rounded-xl text-xs font-semibold"
              />
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {loadingDirectory ? (
                <div className="p-6 text-center text-xs text-text-muted">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-brand-500" />
                </div>
              ) : directoryUsers.length === 0 ? (
                <p className="text-xs text-text-muted text-center py-4">{t('messages.noUsersFound')}</p>
              ) : (
                directoryUsers.map(u => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => void handleStartChatWith(u)}
                    className="w-full text-left p-2.5 rounded-xl border border-border hover:border-brand-400 hover:bg-brand-50/40 flex items-center justify-between gap-2 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-black text-xs flex items-center justify-center shrink-0">
                        {u.nom.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-text-primary truncate">
                          {u.nom} {u.cognoms}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">{u.email}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase shrink-0">
                      {u.rol}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
