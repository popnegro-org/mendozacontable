// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import NotificationSandbox from './NotificationSandbox'

afterEach(() => cleanup())

describe('NotificationSandbox', () => {
  it('simulates an email using only a synthetic recipient', () => {
    render(<NotificationSandbox />)
    fireEvent.click(screen.getByRole('button', { name: /simular notificación/i }))
    expect(screen.getByText('Entregada (simulada)')).toBeTruthy()
    expect(screen.getAllByText(/cliente@example\.invalid/)).toHaveLength(2)
  })

  it('rejects real recipient addresses without sending anything', () => {
    render(<NotificationSandbox />)
    fireEvent.change(screen.getByLabelText(/destinatario ficticio/i), {
      target: { value: 'cliente@gmail.com' },
    })
    fireEvent.click(screen.getByRole('button', { name: /simular notificación/i }))
    expect(screen.getByRole('alert').textContent).toMatch(/terminada en \.invalid/)
    expect(screen.queryByText('Entregada (simulada)')).toBeNull()
  })

  it('retries with the original recipient and scenario after the form is edited', () => {
    render(<NotificationSandbox />)
    fireEvent.change(screen.getByLabelText(/resultado a simular/i), {
      target: { value: 'deferred' },
    })
    fireEvent.click(screen.getByRole('button', { name: /simular notificación/i }))
    expect(screen.getByText('Diferida (simulada)')).toBeTruthy()

    fireEvent.change(screen.getByLabelText(/destinatario ficticio/i), {
      target: { value: 'otro@example.invalid' },
    })
    fireEvent.change(screen.getByLabelText(/resultado a simular/i), {
      target: { value: 'success' },
    })
    fireEvent.change(screen.getByLabelText(/honorarios/i), {
      target: { value: '99999' },
    })

    fireEvent.click(screen.getByRole('button', { name: /simular reintento/i }))
    expect(screen.getByText('2 / 3')).toBeTruthy()
    expect(screen.getByText('Diferida (simulada)')).toBeTruthy()
    expect(screen.getAllByText(/cliente@example\.invalid/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/otro@example\.invalid/)).toBeNull()
  })
})
