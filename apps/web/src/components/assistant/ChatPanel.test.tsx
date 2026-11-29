import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatPanel } from './ChatPanel';
import { api } from '../../lib/api';
import { useAppStore } from '../../store/useAppStore';

describe('ChatPanel', () => {
  beforeEach(() => {
    useAppStore.setState({ persona: 'asthma', city: 'New Delhi' });
  });

  it('renders persona-aware starter prompts and sends messages accessibly', async () => {
    const chatSpy = vi.spyOn(api, 'chat').mockResolvedValue({
      reply: 'Run a purifier sized to 240 m³/h and keep windows sealed.',
      suggestedActions: [{ label: 'Plan my day', prompt: 'Generate a low-emission routine.' }],
      meta: { model: 'demo', demo: true },
    });

    render(<ChatPanel aqi={415} />);

    expect(screen.getByRole('log', { name: /conversation history/i })).toBeInTheDocument();
    expect(screen.getAllByText('Asthma / respiratory').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByRole('button', { name: /size a purifier for a 20 m² bedroom/i }),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/message the assistant/i);
    fireEvent.change(input, { target: { value: 'How do I size a purifier?' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/240 m³\/h/)).toBeInTheDocument();
    });

    expect(chatSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        persona: 'asthma',
        city: 'New Delhi',
        aqi: 415,
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /clear conversation/i }));
    expect(screen.queryByText(/240 m³\/h/)).not.toBeInTheDocument();
    chatSpy.mockRestore();
  });
});
