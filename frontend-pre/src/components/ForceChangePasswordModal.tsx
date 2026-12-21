import React, { useState } from 'react'
import { Lock, ShieldAlert, Loader2, LogOut, CheckCircle2, AlertCircle } from 'lucide-react'
import api from '../api/client'
import { useAuth } from '../context/AuthContext'

export const ForceChangePasswordModal: React.FC = () => {
  const { user, refreshUser, logout, isAdminImpersonating } = useAuth()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  if (!user?.must_change_password || isAdminImpersonating) {
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!oldPassword.trim()) {
      setError('Introdueix la contrasenya temporal que has rebut per correu.')
      return
    }
    if (newPassword.length < 6) {
      setError('La nova contrasenya ha de tenir almenys 6 caràcters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Les noves contrasenyes no coincideixen.')
      return
    }
    if (newPassword === oldPassword) {
      setError('La nova contrasenya ha de ser diferent de la temporal.')
      return
    }

    setSaving(true)
    try {
      await api.post('/auth/change-password', {
        old_password: oldPassword,
        new_password: newPassword
      })
      setDone(true)
      await refreshUser()
    } catch (err: any) {
      setError(err.response?.data?.error || 'No s’ha pogut canviar la contrasenya. Revisa la temporal.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Canvi obligatori de contrasenya</h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Benvingut/da, <strong>{user.nom}</strong>. Estàs accedint amb una contrasenya temporal. Per seguretat, tria la teva nova contrasenya abans de continuar.
            </p>
          </div>
        </div>

        {done ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2.5 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Contrasenya actualitzada! Entrant a TrainEE...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Contrasenya temporal *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={oldPassword}
                  onChange={e => setOldPassword(e.target.value)}
                  placeholder="Enganxa la contrasenya del correu"
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nova contrasenya (mínim 6 caràcters) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Escriu una contrasenya segura"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Repeteix la nova contrasenya *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Confirma la nova contrasenya"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <button
                type="submit"
                disabled={saving}
                className="btn-primary w-full py-2.5 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Guardar i entrar a TrainEE</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="w-full py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Tancar sessió</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
