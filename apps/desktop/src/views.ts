export interface View {
  id: string
  label: string
  summary: string
  planned: string[]
}

export const PREVIEW_STATUS = 'Synthetic data'

export const views: View[] = [
  {
    id: 'overview',
    label: 'Overview',
    summary: 'Synthetic preview of vault and client activity.',
    planned: [],
  },
  {
    id: 'setup',
    label: 'Setup',
    summary: 'Planned first-run steps for the owner.',
    planned: ['Choose a local key store', 'Review isolation checks'],
  },
  {
    id: 'vault',
    label: 'Vault',
    summary: 'Planned metadata-only list of protected records. Values are never shown to agents.',
    planned: ['List record names', 'Lock and unlock'],
  },
  {
    id: 'clients',
    label: 'Clients',
    summary: 'Planned list of agent clients and their transport-bound identity.',
    planned: ['Pair a client', 'Revoke a client'],
  },
  {
    id: 'audit',
    label: 'Audit',
    summary: 'Planned status-only event history without secret values.',
    planned: ['Browse events', 'Verify integrity'],
  },
  {
    id: 'policy',
    label: 'Policy',
    summary: 'Planned deny-by-default rules for destinations and operations.',
    planned: ['Review rules', 'Edit a rule'],
  },
  {
    id: 'settings',
    label: 'Settings',
    summary: 'Planned local settings. The system webview may use the network independently.',
    planned: ['Idle lock timeout', 'Display options'],
  },
]
