export const queryKeys = {
  finances: {
    all: ['finances'] as const,
    reconciliation: () => [...queryKeys.finances.all, 'reconciliation'] as const,
    reconciliationAlies: () => [...queryKeys.finances.all, 'reconciliation-alies'] as const,
    masters: () => [...queryKeys.finances.all, 'masters'] as const,
    factures: () => [...queryKeys.finances.all, 'factures'] as const,
    compres: () => [...queryKeys.finances.all, 'compres'] as const,
    despeses: () => [...queryKeys.finances.all, 'despeses'] as const,
  },
  academia: {
    all: ['academia'] as const,
    manager: () => [...queryKeys.academia.all, 'manager'] as const,
    catalog: () => [...queryKeys.academia.all, 'catalog'] as const,
    lesson: (id: string) => [...queryKeys.academia.all, 'lesson', id] as const,
    analytics: (id: string) => [...queryKeys.academia.all, 'analytics', id] as const,
  },
} as const
