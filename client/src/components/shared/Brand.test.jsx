import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeButton } from './Brand';
import { initializeTheme } from '@/hooks/useTheme';

describe('theme preference', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.dataset.theme = 'dark';
  });
  it('persists a chosen theme and restores it before rendering', () => {
    const view = render(<ThemeButton />);
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('resumelens-theme')).toBe('light');
    view.unmount();
    document.documentElement.dataset.theme = 'dark';
    initializeTheme();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });
  it('keeps multiple theme controls in sync', () => {
    render(
      <>
        <ThemeButton />
        <ThemeButton />
      </>
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Switch to light theme' })[0]);
    expect(screen.getAllByRole('button', { name: 'Switch to dark theme' })).toHaveLength(2);
  });
});
