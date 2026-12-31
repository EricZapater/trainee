import '@testing-library/jest-dom/vitest'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '../../../i18n'
import { ReconciliationActionModal } from './ReconciliationActionModal'
import * as financesApi from '../../../api/finances'
import type { FinClient, FinFacturaVenda, FinMovimentBancari } from '../../../api/finances'

vi.mock('../../../api/finances', async () => {
  const actual = await vi.importActual<typeof import('../../../api/finances')>('../../../api/finances')
  return {
    ...actual,
    conciliarMovimentBancari: vi.fn().mockResolvedValue({}),
  }
})

const mockClients: FinClient[] = [
  {
    id: 'c1',
    nom_fiscal: 'Joan Garcia',
    tipus_id_fiscal: 'NIF',
    nif_cif: '11111111A',
    adreca: '',
    cp: '',
    poblacio: '',
    provincia: '',
    pais: 'ES',
    email: 'joan@example.com',
    telefon: '',
    notes: '',
    actiu: true,
  },
  {
    id: 'c2',
    nom_fiscal: 'Maria Lopez',
    tipus_id_fiscal: 'NIF',
    nif_cif: '22222222B',
    adreca: '',
    cp: '',
    poblacio: '',
    provincia: '',
    pais: 'ES',
    email: 'maria@example.com',
    telefon: '',
    notes: '',
    actiu: true,
  },
]

const makeFactura = (overrides: Partial<FinFacturaVenda>): FinFacturaVenda => ({
  id: 'f1',
  numero_complet: 'F2026-0001',
  tipus_factura: 'F1',
  estat_document: 'emesa',
  client_id: 'c1',
  client_nom: 'Joan Garcia',
  motiu_rectificacio: '',
  unitat_negoci_id: 'un1',
  concepte: 'Quota Trail',
  descripcio_detall: '',
  base_imposable: 57.85,
  iva_percentatge: 21,
  causa_exempcio: '',
  iva_import: 12.15,
  irpf_percentatge: 0,
  irpf_import: 0,
  total_factura: 70,
  import_cobrat: 0,
  import_pendent: 70,
  data_emissio: '2026-11-01',
  data_venciment: '2026-11-05',
  periode_inici: '2026-11-01',
  periode_fi: '2026-11-30',
  estat_cobrament: 'pendent',
  motiu_impagament: '',
  notes_tresoreria: '',
  ...overrides,
})

const makeMov = (overrides: Partial<FinMovimentBancari>): FinMovimentBancari => ({
  id: 'mov1',
  remesa: 'REM-1',
  data_proces: '2026-11-10',
  data_valor: '2026-11-10',
  codi: '',
  concepte: 'TRANSFERENCIA',
  observacions: 'JOAN GARCIA MARIA LOPEZ',
  oficina: '',
  import: 120,
  ordre_importacio: 1,
  estat: 'pendent',
  tipus_conciliacio: '',
  resum_conciliacio: '',
  semafor: 'ambar',
  millor_score: 0,
  candidats: [],
  created_at: '2026-11-10T10:00:00Z',
  ...overrides,
})

function renderModal(props: Partial<React.ComponentProps<typeof ReconciliationActionModal>> & { activeMov: FinMovimentBancari }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onNotify = vi.fn()
  const onClose = vi.fn()
  const onRefreshMasters = vi.fn()
  const res = render(
    <QueryClientProvider client={qc}>
      <ReconciliationActionModal
        pendingFactures={[]}
        pendingCreditCompres={[]}
        pendingCompres={[]}
        pendingDespeses={[]}
        pendingAbonaments={[]}
        emittedOriginFactures={[]}
        clients={mockClients}
        proveidors={[]}
        articles={[]}
        unitats={[{ id: 'un1', codi: 'ENT', nom: 'Entrenaments', descripcio: '', activa: true, ordre: 1 }]}
        series={[]}
        entrenadors={[{ id: 'en1', nom: 'Coach 1' }]}
        fmtEur={n => `${n.toFixed(2)} €`}
        onNotify={onNotify}
        onRefreshMasters={onRefreshMasters}
        onClose={onClose}
        {...props}
      />
    </QueryClientProvider>,
  )
  return { ...res, onNotify, onClose, onRefreshMasters }
}

describe('ReconciliationActionModal', () => {
  beforeAll(async () => {
    await initI18n()
  })

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('keeps selections across athlete switching and sends edited manual imputacions', async () => {
    const f1 = makeFactura({ id: 'f1', numero_complet: 'F2026-0001', client_id: 'c1', client_nom: 'Joan Garcia', import_pendent: 70, total_factura: 70 })
    const f2 = makeFactura({ id: 'f2', numero_complet: 'F2026-0002', client_id: 'c2', client_nom: 'Maria Lopez', concepte: 'Quota Força', import_pendent: 70, total_factura: 70 })

    renderModal({
      activeMov: makeMov({ import: 120 }),
      pendingFactures: [f1, f2],
    })

    // Open the 'Vincular' tab first (since neither invoice alone matches 120€)
    fireEvent.click(screen.getByRole('button', { name: /Vincular a Factures Pendents/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Per atleta' }))
    fireEvent.change(screen.getByLabelText('Selecciona atleta / client'), { target: { value: 'c1' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /F2026-0001/i }))

    // Switch athlete to c2 -> f1 must remain in the selected invoices box
    fireEvent.change(screen.getByLabelText('Selecciona atleta / client'), { target: { value: 'c2' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /F2026-0002/i }))

    // Manually edit allocations: 50 on f1, 70 on f2 (total 120)
    const allocF1 = screen.getByLabelText('Import imputat per a F2026-0001') as HTMLInputElement
    const allocF2 = screen.getByLabelText('Import imputat per a F2026-0002') as HTMLInputElement
    fireEvent.change(allocF1, { target: { value: '50' } })
    fireEvent.change(allocF2, { target: { value: '70' } })

    expect(screen.getByText('Quadrat!')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar i Conciliar Moviment' }))

    await waitFor(() => {
      expect(financesApi.conciliarMovimentBancari).toHaveBeenCalledWith(
        'mov1',
        expect.objectContaining({
          mode: 'factures_venda',
          factura_ids: ['f1', 'f2'],
          imputacions: [
            { factura_id: 'f1', import: 50 },
            { factura_id: 'f2', import: 70 },
          ],
        }),
      )
    })
  })

  it('supports creating a partial R1 credit note from a negative bank movement', async () => {
    const orig = makeFactura({ id: 'orig-1', numero_complet: 'F2026-0010', client_id: 'c1', client_nom: 'Joan Garcia', total_factura: 100, import_pendent: 0, estat_cobrament: 'pagada' })

    renderModal({
      activeMov: makeMov({ import: -40, observacions: 'DEVOLUCIO JOAN GARCIA' }),
      emittedOriginFactures: [orig],
    })

    fireEvent.click(screen.getByRole('button', { name: 'Crear abonament (R1)' }))
    fireEvent.change(screen.getByLabelText(/Factura original/i), { target: { value: 'orig-1' } })

    expect(screen.getByText(/Abonament PARCIAL/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar i Conciliar Moviment' }))

    await waitFor(() => {
      expect(financesApi.conciliarMovimentBancari).toHaveBeenCalledWith(
        'mov1',
        expect.objectContaining({
          mode: 'crear_abonament',
          factura_origen_id: 'orig-1',
        }),
      )
    })
  })
})
