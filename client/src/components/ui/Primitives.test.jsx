import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from './Button';
import { Field, Skeleton, EmptyState, ErrorState } from './Primitives';

afterEach(cleanup);
describe('shared UI primitives', () => {
  it('associates field errors with their input and provides accessible status states', () => {
    render(
      <>
        <Field label="Email" error="Enter an email" />
        <Skeleton label="Loading report" />
        <EmptyState title="No results">Try another search.</EmptyState>
        <ErrorState>Request failed</ErrorState>
      </>
    );
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter an email');
    expect(screen.getByRole('status', { name: 'Loading report' })).toBeInTheDocument();
    expect(screen.getByText('No results')).toBeInTheDocument();
    expect(screen.getByText('Request failed')).toHaveAttribute('role', 'alert');
  });
  it('defaults to a non-submitting button and uses shared variants', () => {
    render(<Button variant="secondary">Cancel</Button>);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('button', 'secondary');
  });
});
