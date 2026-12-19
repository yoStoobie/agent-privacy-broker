import { useEffect, useRef, useState } from 'react'
import { PREVIEW_STATUS, views } from './views'
import { Activity, clients, pendingCount } from './Activity'
import { VaultArt } from './VaultArt'

const icons: Record<string, string> = {
  overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  setup: 'M4 6h5m4 0h7M4 18h9m4 0h3M9 3h4v6H9zM13 15h4v6h-4z',
  vault: 'M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3m-5 5v2',
  clients: 'M3 4h18v13H3zM8 21h8m-4-4v4',
  audit: 'M4 11a8 8 0 1 1 2 7M4 6v5h5m3-4v5l3 2',
  policy: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5',
  settings: 'M9 4l1-2h4l1 2 3 2 2 .1 2 3.5-1.6 2.4 1.6 2.4-2 3.5-2 .1-3 2-1 2h-4l-1-2-3-2-2-.1-2-3.5L3.6 12 2 9.6l2-3.5L6 6zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  preview: 'M9 3h6m-5 0v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13h8',
  chat: 'M5 4h14q2 0 2 2v10q0 2-2 2h-9l-6 4v-4q-1 0-1-2V6q0-2 2-2zM8 9h8m-8 4h5',
}

function Icon({ name }: { name: string }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  )
}

function Dashboard() {
  return (
    <>
      <div className="metrics">
        <section className="vault" aria-labelledby="vault-title">
          <h2 id="vault-title">Vault status</h2>
          <strong>Locked</strong>
          <p>Setup required</p>
          <VaultArt />
        </section>
        <section aria-labelledby="clients-title">
          <h2 id="clients-title">Connected clients</h2>
          <strong>{clients.length}</strong>
          <div className="clients">
            {clients.map(name => <span key={name}>{name}</span>)}
          </div>
        </section>
        <section className="pending" aria-labelledby="pending-title">
          <h2 id="pending-title">Pending approvals</h2>
          <strong>{pendingCount}</strong>
          <p><Icon name="chat" />{pendingCount ? 'Handled in chat' : 'Nothing waiting in chat'}</p>
        </section>
      </div>
      <Activity />
    </>
  )
}

export function App() {
  const [current, setCurrent] = useState(views[0].id)
  const heading = useRef<HTMLHeadingElement>(null)
  const moved = useRef(false)
  const view = views.find(item => item.id === current) ?? views[0]

  useEffect(() => {
    if (moved.current) heading.current?.focus()
  }, [current])

  return (
    <div className="shell">
      <nav aria-label="Preview sections">
        <div className="brand"><Icon name="policy" /><span>Privacy Broker</span></div>
        <ul>
          {views.map(item => (
            <li key={item.id}>
              <button
                type="button"
                title={item.label}
                aria-current={item.id === current ? 'page' : undefined}
                onClick={() => {
                  moved.current = true
                  setCurrent(item.id)
                }}
              >
                <Icon name={item.id} />
                <span>{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="milestone">M1 <span>Design preview</span></div>
      </nav>
      <main aria-labelledby="view-title">
        <header>
          <h1 id="view-title" ref={heading} tabIndex={-1}
            aria-describedby={current === 'setup' || current === 'vault' ? 'lock-state' : undefined}>
            {view.label}
          </h1>
          <p role="status"><Icon name="preview" />{PREVIEW_STATUS}</p>
        </header>
        {current === 'overview' ? <Dashboard /> : current === 'setup' || current === 'vault' ? (
          <section className="owner" aria-labelledby="lock-state">
            <div className="vault">
              <h2 id="lock-state">Vault locked</h2>
              <p>{view.summary}</p>
              <VaultArt />
            </div>
            {current === 'setup' ? (
              <ol>
                <li><strong>Verify device protection</strong>Check the local key store and screen lock before setup.</li>
                <li><strong>Set a vault password</strong>Use only the trusted native window. Never enter a password in chat.</li>
                <li><strong>Add a fictional record</strong>Use synthetic data only. You can cancel an edit without saving.</li>
              </ol>
            ) : (
              <div className="lock-help">
                <h2>How locking works</h2>
                <p>Locking the device or leaving the vault idle for five minutes ends the session and clears unsaved edits.</p>
                <p>Returning to the app requires a fresh unlock. Approval decisions stay in chat.</p>
              </div>
            )}
          </section>
        ) : (
          <section className="preview">
            <p>{view.summary}</p>
            <ul aria-label="Planned operations">
              {view.planned.map(name => (
                <li key={name}>
                  <button type="button" disabled aria-disabled="true">
                    {name}
                  </button>{' '}
                  <span>Unavailable in preview</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  )
}
