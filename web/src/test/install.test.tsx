import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InstallButton } from '../components/InstallButton';

describe('InstallButton', () => {
  it('renders the Kazakh install button label', () => {
    render(<InstallButton />);
    expect(screen.getByRole('button', { name: /Қосымшаны орнату/ })).toBeInTheDocument();
  });

  it('does not claim automatic installation before a prompt is available', () => {
    render(<InstallButton />);
    expect(screen.queryByText(/автоматты түрде орнатылды/)).not.toBeInTheDocument();
  });
});
