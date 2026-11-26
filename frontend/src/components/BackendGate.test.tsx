import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendGate } from './BackendGate';

const health = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock('@/services/health', () => ({ checkHealth: health.check }));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  health.check.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('BackendGate', () => {
  it('renders the app immediately when the backend is healthy', async () => {
    health.check.mockResolvedValue(true);
    render(<BackendGate>app</BackendGate>);
    expect(await screen.findByText('app')).toBeInTheDocument();
    expect(health.check).toHaveBeenCalledTimes(1);
  });

  it('shows the wake-up screen, retries with backoff and hides it on success', async () => {
    health.check.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(false).mockResolvedValue(true);
    render(<BackendGate>app</BackendGate>);
    expect(await screen.findByText('Waking up the server…')).toBeInTheDocument();
    expect(screen.queryByText('app')).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(1000)); // 1st backoff
    expect(health.check).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(2000)); // 2nd backoff (exponential)
    expect(await screen.findByText('app')).toBeInTheDocument();
    expect(health.check).toHaveBeenCalledTimes(3);
  });

  it('stops after a bounded number of attempts and offers a manual retry', async () => {
    health.check.mockResolvedValue(false);
    render(<BackendGate>app</BackendGate>);
    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
    expect(screen.getByText('We can’t reach the server')).toBeInTheDocument();
    expect(health.check).toHaveBeenCalledTimes(10);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(health.check).toHaveBeenCalledTimes(10); // no uncontrolled requests

    health.check.mockResolvedValue(true);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('app')).toBeInTheDocument();
  });
});
