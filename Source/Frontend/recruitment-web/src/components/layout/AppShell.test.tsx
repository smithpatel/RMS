import { fireEvent, render, screen } from '@testing-library/react';
import { LayoutDashboard } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { NavigationItem } from '../../app/types';
import { AppShell } from './AppShell';

const navigation: NavigationItem[] = [{ label: 'Overview', icon: LayoutDashboard }];

describe('app shell navigation', () => {
  it('collapses and expands the sidebar with an accessible toggle', () => {
    render(
      <AppShell
        role="Recruiter"
        active="Overview"
        navigation={navigation}
        userId="user-1"
        userName="Jordan"
        subscriptionStatus="ACTIVE"
        companyName="Acme"
        companyLogoUrl={null}
        onNavigate={() => undefined}
        onSignOut={() => undefined}
      >
        <p>Workspace content</p>
      </AppShell>,
    );

    const collapseButton = screen.getByRole('button', { name: 'Collapse navigation' });
    expect(collapseButton.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapseButton);

    const expandButton = screen.getByRole('button', { name: 'Expand navigation' });
    expect(expandButton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(expandButton);
    expect(screen.getByRole('button', { name: 'Collapse navigation' }).getAttribute('aria-expanded')).toBe('true');
  });
});
