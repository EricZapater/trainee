import api from './client'

export interface Form {
  id: string
  titol: string
  descripcio: string | null
  imatges: string[]
  tags: string[]
  actiu: boolean
  notificar_entrenadors: boolean
  created_at: string
}

export interface FormQuestion {
  id: string
  form_id: string
  pregunta: string
  tipus: 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | 'boolean'
  opcions: string | null
  permet_altres?: boolean
  obligatori: boolean
  ordre: number
  imatges: string[]
  created_at: string
}

export interface FormWithQuestions extends Form {
  questions: FormQuestion[]
  questions_count?: number
  responses_count: number
}

export interface FormAnswer {
  id: string
  response_id: string
  question_id: string
  valor: string | null
  is_interesting?: boolean
  comentari?: string | null
  created_at: string
}

export interface FormResponse {
  id: string
  form_id: string
  nom_candidat: string
  email_candidat: string
  telefon_candidat: string | null
  estat: 'pendent' | 'contactat' | 'descartat' | 'acceptat'
  is_interesting?: boolean
  comentari?: string | null
  atleta_id?: string | null
  entrenador_id?: string | null
  atleta_nom?: string | null
  entrenador_nom?: string | null
  created_at: string
}

export interface FormResponseWithAnswers extends FormResponse {
  answers: FormAnswer[]
}

// Entrenador Endpoints
export const listForms = async (): Promise<FormWithQuestions[]> => {
  const { data } = await api.get<FormWithQuestions[]>('/entrenador/forms')
  return data
}

// Backwards compatibility alias
export const getForms = listForms

export const createForm = async (
  titol: string, 
  descripcio: string | null, 
  actiu: boolean, 
  imatges?: string[], 
  notificar_entrenadors?: boolean,
  tags?: string[]
): Promise<Form> => {
  const { data } = await api.post<Form>('/entrenador/forms', { 
    titol, 
    descripcio, 
    actiu, 
    imatges: imatges || [], 
    notificar_entrenadors: !!notificar_entrenadors,
    tags: tags || []
  })
  return data
}

export const getFormDetails = async (id: string): Promise<FormWithQuestions> => {
  const { data } = await api.get<FormWithQuestions>(`/entrenador/forms/${id}`)
  return data
}

// Backwards compatibility alias
export const getFormById = getFormDetails

export const updateForm = async (
  id: string, 
  payload: { titol: string; descripcio: string | null; actiu: boolean; imatges?: string[]; notificar_entrenadors?: boolean; tags?: string[] }
): Promise<void> => {
  await api.put(`/entrenador/forms/${id}`, payload)
}

export const updateFormTags = async (id: string, tags: string[]): Promise<{ tags: string[] }> => {
  const { data } = await api.patch<{ tags: string[] }>(`/entrenador/forms/${id}/tags`, { tags })
  return data
}

export const deleteForm = async (id: string): Promise<void> => {
  await api.delete(`/entrenador/forms/${id}`)
}

export const cloneForm = async (id: string): Promise<{ id: string; message: string }> => {
  const { data } = await api.post<{ id: string; message: string }>(`/entrenador/forms/${id}/clone`)
  return data
}

export const addFormQuestion = async (
  formId: string, 
  payload: { pregunta: string; tipus: string; opcions: string | null; permet_altres?: boolean; obligatori: boolean; ordre: number; imatges?: string[] }
): Promise<FormQuestion> => {
  const { data } = await api.post<FormQuestion>(`/entrenador/forms/${formId}/questions`, payload)
  return data
}

export const updateFormQuestion = async (
  formId: string, 
  questionId: string, 
  payload: { pregunta: string; tipus: string; opcions: string | null; permet_altres?: boolean; obligatori: boolean; ordre: number; imatges?: string[] }
): Promise<void> => {
  await api.put(`/entrenador/forms/${formId}/questions/${questionId}`, payload)
}

export const deleteFormQuestion = async (formId: string, questionId: string): Promise<void> => {
  await api.delete(`/entrenador/forms/${formId}/questions/${questionId}`)
}

export const reorderFormQuestions = async (formId: string, updates: { id: string; ordre: number }[]): Promise<void> => {
  await api.put(`/entrenador/forms/${formId}/questions/reorder`, updates)
}

export const getFormResponses = async (formId: string): Promise<FormResponseWithAnswers[]> => {
  const { data } = await api.get<FormResponseWithAnswers[]>(`/entrenador/forms/${formId}/responses`)
  return data
}

export const updateResponseStatus = async (responseId: string, estat: string): Promise<void> => {
  await api.put(`/entrenador/responses/${responseId}/status`, { estat })
}

export const updateFormResponseDetails = async (
  responseId: string,
  payload: { estat?: string; is_interesting?: boolean; comentari?: string | null }
): Promise<void> => {
  await api.put(`/entrenador/responses/${responseId}`, payload)
}

export const updateFormAnswer = async (
  answerId: string,
  payload: { is_interesting?: boolean; comentari?: string | null }
): Promise<void> => {
  await api.put(`/entrenador/answers/${answerId}`, payload)
}

export const assignFormResponse = async (
  responseId: string,
  assign: boolean
): Promise<{ message: string; entrenador_id: string | null; entrenador_nom: string | null }> => {
  const { data } = await api.put<{ message: string; entrenador_id: string | null; entrenador_nom: string | null }>(
    `/entrenador/responses/${responseId}/assign`, 
    { assign }
  )
  return data
}

export interface CreateUserFromFormResponsePayload {
  nom: string
  cognoms: string
  email: string
  entrenador_id: string
  idioma: 'CAT' | 'ESP' | 'ENG'
  compromis_wellness: boolean
}

export const createUserFromFormResponse = async (
  responseId: string,
  payload: CreateUserFromFormResponsePayload
): Promise<{ usuari_id: string; atleta_id: string; entrenador_id: string; entrenador_nom: string; email: string; message: string }> => {
  const { data } = await api.post(`/entrenador/responses/${responseId}/create-user`, payload)
  return data
}

// Public Endpoints
export const getPublicForm = async (id: string): Promise<FormWithQuestions> => {
  const { data } = await api.get<FormWithQuestions>(`/public/forms/${id}`)
  return data
}

export const submitFormResponse = async (
  id: string, 
  payload: { 
    nom_candidat: string; 
    email_candidat: string; 
    telefon_candidat?: string; 
    answers: { question_id: string; valor: string | null }[] 
  }
): Promise<{ message: string; id: string }> => {
  const { data } = await api.post<{ message: string; id: string }>(`/public/forms/${id}/submit`, payload)
  return data
}
