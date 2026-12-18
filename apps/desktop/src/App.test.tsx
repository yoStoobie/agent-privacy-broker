import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'
import { PREVIEW_STATUS, views } from './views'

afterEach(cleanup)

describe('desktop preview', () => {
  it('lists seven labelled views and the preview notice', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Preview sections' })
    expect(nav.querySelectorAll('button')).toHaveLength(7)
    expect(screen.getByRole('status').textContent).toContain(PREVIEW_STATUS)
  })

  it('exposes navigation as native buttons in view order with no tab-order overrides', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Preview sections' })
    const buttons = [...nav.querySelectorAll('button')]
    expect(buttons.map(button => button.textContent)).toEqual(views.map(view => view.label))
    for (const button of buttons) {
      expect(button.tagName).toBe('BUTTON')
      expect(button.getAttribute('type')).toBe('button')
      expect(button.hasAttribute('tabindex')).toBe(false)
      expect(button.hasAttribute('disabled')).toBe(false)
    }
    const overrides = document.body.querySelectorAll('[tabindex]:not(h1), [accesskey]')
    expect(overrides).toHaveLength(0)
  })

  it('does not move focus on first render and keeps the heading out of the tab order', () => {
    render(<App />)
    expect(document.activeElement).toBe(document.body)
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('tabindex')).toBe('-1')
  })

  it('moves content and focus to the new view heading', () => {
    render(<App />)
    const target = views[4]
    const button = screen.getByRole('button', { name: target.label })
    button.focus()
    fireEvent.click(button)
    const heading = screen.getByRole('heading', { level: 1, name: target.label })
    expect(document.activeElement).toBe(heading)
    expect(button.getAttribute('aria-current')).toBe('page')
    expect(screen.getByText(target.summary)).toBeTruthy()
  })

  it('keeps every planned operation disabled and labelled', () => {
    for (const view of views.filter(view => view.planned.length)) {
      render(<App />)
      fireEvent.click(screen.getByRole('button', { name: view.label }))
      const operations = screen.getByRole('list', { name: 'Planned operations' })
      const buttons = operations.querySelectorAll('button')
      expect(buttons).toHaveLength(view.planned.length)
      for (const operation of buttons) expect((operation as HTMLButtonElement).disabled).toBe(true)
      expect(operations.textContent).toContain('Unavailable in preview')
      cleanup()
    }
  })

  it('shows synthetic status without a desktop approval surface', () => {
    render(<App />)
    expect(screen.getByRole('status').textContent).toContain('Synthetic data')
    const region = (name: string) => within(screen.getByRole('region', { name }))
    expect(region('Vault status').getByText('Locked')).toBeTruthy()
    expect(region('Connected clients').getByText('3')).toBeTruthy()
    expect(region('Pending approvals').getByText('2')).toBeTruthy()
    expect(region('Pending approvals').getByText('Handled in chat')).toBeTruthy()
    expect(region('Recent activity').getAllByText('In chat')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /approv|deny|cancel/i })).toBeNull()
    expect(within(screen.getByRole('main')).queryAllByRole('button')).toHaveLength(0)
  })

  it('filters only the activity list and restores all five events', () => {
    render(<App />)
    const filter = screen.getByRole('combobox', { name: 'Filter activity by client' })
    const table = within(screen.getByRole('table', { name: 'Recent activity' }))
    fireEvent.change(filter, { target: { value: 'Atlas' } })
    expect(table.getAllByText('Atlas')).toHaveLength(2)
    expect(table.queryByText('Orbit')).toBeNull()
    expect(table.queryByText('Relay')).toBeNull()
    expect(screen.getByText('2')).toBeTruthy()
    fireEvent.change(filter, { target: { value: '' } })
    expect(table.getAllByRole('row')).toHaveLength(6)
  })

  it('allows only the local filter and has no free text or external references', () => {
    const { container } = render(<App />)
    for (const view of views) {
      fireEvent.click(screen.getByRole('button', { name: view.label }))
      expect(container.querySelectorAll('select')).toHaveLength(view.id === 'overview' ? 1 : 0)
      expect(container.querySelectorAll('input, textarea, [contenteditable], form, a[href], img, iframe')).toHaveLength(0)
    }
  })
})
