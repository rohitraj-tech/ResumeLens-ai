import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { LandingPage } from './LandingPage';
afterEach(cleanup);

describe('landing page', () => {
  it('switches the labeled fictional preview and opens the FAQ', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Suggestions' }));
    expect(screen.getByText('Illustrative suggestion · not an AI result')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Suggestions' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    const question = screen.getByText('Is resume analysis available now?');
    fireEvent.click(question);
    expect(question.closest('details')).toHaveAttribute('open');
  });
  it('links to implemented destinations and supports keyboard navigation in the mobile menu and preview', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /Analyze Resume/i })).toHaveAttribute(
      'href',
      '/app/prepare'
    );
    expect(screen.getByRole('link', { name: /Explore Demo/i })).toHaveAttribute(
      'href',
      '#demo-preview'
    );
    expect(screen.getByText('FICTIONAL PREVIEW')).toBeInTheDocument();
    const menu = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    const mobile = screen.getByRole('navigation', { name: 'Mobile navigation' });
    expect(within(mobile).getByRole('link', { name: 'Engineering' })).toHaveAttribute(
      'href',
      '/app/lab'
    );
    expect(within(mobile).getByRole('link', { name: 'Get Started' })).toHaveAttribute(
      'href',
      '/register'
    );
    fireEvent.keyDown(mobile, { key: 'Escape' });
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    const evidence = screen.getByRole('tab', { name: 'Evidence' });
    fireEvent.keyDown(evidence, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Suggestions' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Suggestions' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
