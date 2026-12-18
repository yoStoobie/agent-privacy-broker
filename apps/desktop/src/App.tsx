import { useEffect, useRef, useState } from 'react'
import { PREVIEW_STATUS, views } from './views'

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
        <ul>
          {views.map(item => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={item.id === current ? 'page' : undefined}
                onClick={() => {
                  moved.current = true
                  setCurrent(item.id)
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main aria-labelledby="view-title">
        <p role="status" className="banner">
          Design preview with no data. {PREVIEW_STATUS}.
        </p>
        <h1 id="view-title" ref={heading} tabIndex={-1}>
          {view.label}
        </h1>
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
      </main>
    </div>
  )
}
