import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CandidatesScreen } from './RecruiterScreens';

describe('candidate list loading', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a busy indicator while loading candidates', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));

    render(<CandidatesScreen onAddCandidate={() => undefined} />);

    expect(screen.getByRole('status').textContent).toContain('Loading candidates...');
  });
});
