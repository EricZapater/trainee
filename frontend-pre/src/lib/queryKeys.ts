export const queryKeys = {
  finances: {
    all: ['finances'] as const,
    reconciliation: () => [...queryKeys.finances.all, 'reconciliation'] as const,
    reconciliationAlies: () => [...queryKeys.finances.all, 'reconciliation-alies'] as const,
    masters: () => [...queryKeys.finances.all, 'masters'] as const,
    factures: () => [...queryKeys.finances.all, 'factures'] as const,
    compres: () => [...queryKeys.finances.all, 'compres'] as const,
    despeses: () => [...queryKeys.finances.all, 'despeses'] as const,
    graella: (mes: string) => [...queryKeys.finances.all, 'graella', mes] as const,
    report: (start: string, end: string, mode: string) =>
      [...queryKeys.finances.all, 'report', start, end, mode] as const,
    cashflow: (horizonDies: number, inclouEndarrerits: boolean) =>
      [...queryKeys.finances.all, 'cashflow', horizonDies, inclouEndarrerits] as const,
    dynamicCashflow: (pastMonths: number, futureMonths: number) =>
      [...queryKeys.finances.all, 'dynamic-cashflow', pastMonths, futureMonths] as const,
    liquidacio: (mes: string, mode: string) =>
      [...queryKeys.finances.all, 'liquidacio', mes, mode] as const,
  },
  academia: {
    all: ['academia'] as const,
    manager: () => [...queryKeys.academia.all, 'manager'] as const,
    catalog: () => [...queryKeys.academia.all, 'catalog'] as const,
    lesson: (id: string) => [...queryKeys.academia.all, 'lesson', id] as const,
    analytics: (id: string) => [...queryKeys.academia.all, 'analytics', id] as const,
  },
  modules: {
    all: ['modules'] as const,
    active: (scope?: string) =>
      scope
        ? ([...queryKeys.modules.all, 'active', scope] as const)
        : ([...queryKeys.modules.all, 'active'] as const),
    admin: () => [...queryKeys.modules.all, 'admin'] as const,
  },
} as const
