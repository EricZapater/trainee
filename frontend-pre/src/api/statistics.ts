import api from './client'

export interface StatsLabelCount {
  label: string
  count: number
  pct: number
}

export interface StatsOnboardingFormRef {
  id: string
  titol: string
  responses_count: number
}

export interface StatsOnboardingSales {
  total_responses: number
  forms: StatsOnboardingFormRef[]
  by_status: StatsLabelCount[]
  acceptat_pct: number
  closed_conversion_pct: number
}

export interface StatsChannelSlice {
  channel: string
  count: number
  pct: number
  altres_details?: StatsLabelCount[]
}

export interface StatsMonthlyResponsePoint {
  month: string
  total: number
  by_channel: Record<string, number>
  by_status: Record<string, number>
}

export interface StatsAcquisition {
  matched_questions: string[]
  by_channel: StatsChannelSlice[]
  monthly_evolution: StatsMonthlyResponsePoint[]
}

export interface StatsAthleteTenure {
  total_athletes: number
  active_athletes: number
  inactive_athletes: number
  avg_active_days_all: number
  avg_active_months_all: number
  avg_active_days_active: number
  avg_active_months_active: number
  avg_active_days_inactive: number
  avg_active_months_inactive: number
  distribution: StatsLabelCount[]
}

export interface StatsRecentDeactivation {
  usuari_id: string
  nom: string
  email: string
  motiu: string
  observacions: string
  created_at: string
}

export interface StatsDeactivationReasons {
  total_deactivations: number
  by_reason: StatsLabelCount[]
  recent: StatsRecentDeactivation[]
}

export interface StatsMonthlyMRRPoint {
  month: string
  quota_amb_iva: number
  quota_sense_iva: number
  vendes_amb_iva: number
  vendes_sense_iva: number
  total_amb_iva: number
  total_sense_iva: number
  active_athletes: number
  avg_per_athlete_amb_iva: number
  avg_per_athlete_sense_iva: number
}

export interface StatsMRR {
  current_month: string
  active_athletes_now: number
  contracted_quota_amb_iva: number
  contracted_quota_sense_iva: number
  avg_contracted_per_athlete_amb_iva: number
  avg_contracted_per_athlete_sense_iva: number
  latest_month_total_amb_iva: number
  latest_month_total_sense_iva: number
  latest_month_avg_per_athlete_amb_iva: number
  latest_month_avg_per_athlete_sense_iva: number
  avg_last_3m_per_athlete_amb_iva: number
  avg_last_3m_per_athlete_sense_iva: number
  monthly: StatsMonthlyMRRPoint[]
}

export interface StatisticsDashboardResponse {
  months: number
  generated_at: string
  onboarding_sales: StatsOnboardingSales
  acquisition: StatsAcquisition
  athlete_tenure: StatsAthleteTenure
  deactivation_reasons: StatsDeactivationReasons
  mrr: StatsMRR
}

export async function getStatisticsDashboard(months: number | 'all' = 12): Promise<StatisticsDashboardResponse> {
  const res = await api.get<StatisticsDashboardResponse>(`/estadistiques/dashboard?months=${months}`)
  return res.data
}
