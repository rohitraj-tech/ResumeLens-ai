import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { documentRequest } from '@/features/documents/api';
import { SkillsPage } from './SkillsPage';

vi.mock('@/features/documents/api', () => ({ documentRequest: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe('skill intelligence filters', () => {
  it('shows related requirements and keeps the self-reported task available', async () => {
    documentRequest.mockImplementation(async (path) =>
      path.startsWith('/analyses?')
        ? { items: [{ _id: 'sample', provider: 'mock', createdAt: '2025-01-01' }] }
        : {
            provider: 'mock',
            requirements: [
              {
                skill: 'React',
                normalizedSkill: 'react',
                importance: 'preferred',
                match: 'related'
              },
              {
                skill: 'Python',
                normalizedSkill: 'python',
                importance: 'required',
                match: 'missing'
              }
            ],
            tasks: []
          }
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/app/skills?id=sample']}>
          <SkillsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    await screen.findByRole('row', { name: /React/ });
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter' }), {
      target: { value: 'related' }
    });
    expect(screen.getByRole('row', { name: /React/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Python/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Learning task completed')).toBeInTheDocument();
  });
});
