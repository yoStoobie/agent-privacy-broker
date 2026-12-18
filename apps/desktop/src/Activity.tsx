import { useState } from 'react'

const ICONS = {
  request: 'M4 5h16v11H9l-5 4z',
  connect: 'M9 7V3m6 4V3M6 7h12v4a6 6 0 0 1-12 0zm6 10v4',
  policy: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zm-3 9l2 2 4-4',
  vault: 'M6 11h12v9H6zm3 0V8a3 3 0 0 1 6 0v3',
}

const EVENTS = [
  { icon: 'request', label: 'Access request', client: 'Atlas', done: false, time: '09:42' },
  { icon: 'request', label: 'Access request', client: 'Orbit', done: false, time: '09:38' },
  { icon: 'connect', label: 'Client connected', client: 'Relay', done: true, time: '09:15' },
  { icon: 'policy', label: 'Policy checked', client: 'Atlas', done: true, time: '08:57' },
  { icon: 'vault', label: 'Vault locked', client: 'Orbit', done: true, time: '08:30' },
] as const

export const clients = ['Atlas', 'Orbit', 'Relay']
export const pendingCount = EVENTS.filter(event => !event.done).length

export function Activity() {
  const [client, setClient] = useState('')
  const rows = EVENTS.filter(event => !client || event.client === client)

  return (
    <section className="activity" aria-labelledby="activity-title">
      <div className="activity-head">
        <h2 id="activity-title">Recent activity</h2>
        <select
          aria-label="Filter activity by client"
          value={client}
          onChange={event => setClient(event.target.value)}
        >
          <option value="">All clients</option>
          {clients.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <table aria-labelledby="activity-title">
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Client</th>
            <th scope="col">Status</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(event => (
            <tr key={event.label + event.client}>
              <td>
                <span className="event">
                  <span aria-hidden="true" className="event-icon">
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d={ICONS[event.icon]} />
                    </svg>
                  </span>
                  {event.label}
                </span>
              </td>
              <td>{event.client}</td>
              <td>
                {event.done ? (
                  <span className="badge complete">Completed</span>
                ) : (
                  <span className="badge pending">In chat</span>
                )}
              </td>
              <td>{event.time}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
