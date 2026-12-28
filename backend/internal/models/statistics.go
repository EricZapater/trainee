package models

import "time"

type StatsLabelCount struct {
	Label string  `json:"label"`
	Count int     `json:"count"`
	Pct   float64 `json:"pct"`
}

type StatsOnboardingFormRef struct {
	ID             string `json:"id"`
	Titol          string `json:"titol"`
	ResponsesCount int    `json:"responses_count"`
}

type StatsOnboardingSales struct {
	TotalResponses      int                      `json:"total_responses"`
	Forms               []StatsOnboardingFormRef `json:"forms"`
	ByStatus            []StatsLabelCount        `json:"by_status"`
	AcceptatPct         float64                  `json:"acceptat_pct"`
	ClosedConversionPct float64                  `json:"closed_conversion_pct"`
}

type StatsChannelSlice struct {
	Channel       string            `json:"channel"`
	Count         int               `json:"count"`
	Pct           float64           `json:"pct"`
	AltresDetails []StatsLabelCount `json:"altres_details,omitempty"`
}

type StatsMonthlyResponsePoint struct {
	Month     string         `json:"month"`
	Total     int            `json:"total"`
	ByChannel map[string]int `json:"by_channel"`
	ByStatus  map[string]int `json:"by_status"`
}

type StatsAcquisition struct {
	MatchedQuestions []string                    `json:"matched_questions"`
	ByChannel        []StatsChannelSlice         `json:"by_channel"`
	MonthlyEvolution []StatsMonthlyResponsePoint `json:"monthly_evolution"`
}

type StatsAthleteTenure struct {
	TotalAthletes           int               `json:"total_athletes"`
	ActiveAthletes          int               `json:"active_athletes"`
	InactiveAthletes        int               `json:"inactive_athletes"`
	AvgActiveDaysAll        float64           `json:"avg_active_days_all"`
	AvgActiveMonthsAll      float64           `json:"avg_active_months_all"`
	AvgActiveDaysActive     float64           `json:"avg_active_days_active"`
	AvgActiveMonthsActive   float64           `json:"avg_active_months_active"`
	AvgActiveDaysInactive   float64           `json:"avg_active_days_inactive"`
	AvgActiveMonthsInactive float64           `json:"avg_active_months_inactive"`
	Distribution            []StatsLabelCount `json:"distribution"`
}

type StatsRecentDeactivation struct {
	UsuariID     string    `json:"usuari_id"`
	Nom          string    `json:"nom"`
	Email        string    `json:"email"`
	Motiu        string    `json:"motiu"`
	Observacions string    `json:"observacions"`
	CreatedAt    time.Time `json:"created_at"`
}

type StatsDeactivationReasons struct {
	TotalDeactivations int                       `json:"total_deactivations"`
	ByReason           []StatsLabelCount         `json:"by_reason"`
	Recent             []StatsRecentDeactivation `json:"recent"`
}

type StatsMonthlyMRRPoint struct {
	Month                  string  `json:"month"`
	QuotaAmbIva            float64 `json:"quota_amb_iva"`
	QuotaSenseIva          float64 `json:"quota_sense_iva"`
	VendesAmbIva           float64 `json:"vendes_amb_iva"`
	VendesSenseIva         float64 `json:"vendes_sense_iva"`
	TotalAmbIva            float64 `json:"total_amb_iva"`
	TotalSenseIva          float64 `json:"total_sense_iva"`
	ActiveAthletes         int     `json:"active_athletes"`
	AvgPerAthleteAmbIva    float64 `json:"avg_per_athlete_amb_iva"`
	AvgPerAthleteSenseIva  float64 `json:"avg_per_athlete_sense_iva"`
}

type StatsMRR struct {
	CurrentMonth                   string                 `json:"current_month"`
	ActiveAthletesNow              int                    `json:"active_athletes_now"`
	ContractedQuotaAmbIva          float64                `json:"contracted_quota_amb_iva"`
	ContractedQuotaSenseIva        float64                `json:"contracted_quota_sense_iva"`
	AvgContractedPerAthleteAmbIva  float64                `json:"avg_contracted_per_athlete_amb_iva"`
	AvgContractedPerAthleteSenseIva float64               `json:"avg_contracted_per_athlete_sense_iva"`
	LatestMonthTotalAmbIva         float64                `json:"latest_month_total_amb_iva"`
	LatestMonthTotalSenseIva       float64                `json:"latest_month_total_sense_iva"`
	LatestMonthAvgPerAthleteAmbIva float64                `json:"latest_month_avg_per_athlete_amb_iva"`
	LatestMonthAvgPerAthleteSenseIva float64              `json:"latest_month_avg_per_athlete_sense_iva"`
	AvgLast3MonthsPerAthleteAmbIva float64                `json:"avg_last_3m_per_athlete_amb_iva"`
	AvgLast3MonthsPerAthleteSenseIva float64              `json:"avg_last_3m_per_athlete_sense_iva"`
	Monthly                        []StatsMonthlyMRRPoint `json:"monthly"`
}

type StatisticsDashboardResponse struct {
	Months              int                      `json:"months"`
	GeneratedAt         time.Time                `json:"generated_at"`
	OnboardingSales     StatsOnboardingSales     `json:"onboarding_sales"`
	Acquisition         StatsAcquisition         `json:"acquisition"`
	AthleteTenure       StatsAthleteTenure       `json:"athlete_tenure"`
	DeactivationReasons StatsDeactivationReasons `json:"deactivation_reasons"`
	MRR                 StatsMRR                 `json:"mrr"`
}
