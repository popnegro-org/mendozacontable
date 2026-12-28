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

  it('allows a deferred simulation to be retried with the same scenario', () => {
    render(<NotificationSandbox />)
    fireEvent.change(screen.getByLabelText(/resultado a simular/i), {
      target: { value: 'deferred' },
    })
    fireEvent.click(screen.getByRole('button', { name: /simular notificación/i }))
    expect(screen.getByText('Diferida (simulada)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /simular reintento/i }))
    expect(screen.getByText('2 / 3')).toBeTruthy()
    expect(screen.getByText('Diferida (simulada)')).toBeTruthy()
  })
})
