import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserManagementScreen } from './AdminScreens';

describe('user management', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a busy indicator while loading users', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));

    render(<UserManagementScreen />);

    expect(screen.getByRole('button', { name: 'Refreshing users...' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getAllByRole('status').some((status) => status.textContent?.includes('Loading users...'))).toBe(true);
  });

  it('disables save changes until required edit fields are valid', async () => {
    const userId = '00000000-0000-4000-8000-000000000002';
    const user = {
      id: userId,
      email: 'ada@example.com',
      employeeId: null,
      firstName: 'Ada',
      lastName: 'Lovelace',
      displayName: 'Ada Lovelace',
      jobTitle: null,
      department: null,
      status: 'ACTIVE',
      isEnabled: true,
      emailVerified: true,
      roles: ['RECRUITER'],
      lastLoginAt: null,
    };
    const details = {
      id: userId,
      email: 'ada@example.com',
      firstName: 'Ada',
      middleName: null,
      lastName: 'Lovelace',
      mobileNumber: null,
      jobTitle: null,
      department: null,
      roles: ['RECRUITER'],
      isEnabled: true,
      status: 'ACTIVE',
      version: 1,
    };

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.endsWith(`/users/${userId}`)) {
        return new Response(JSON.stringify(details), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ items: [user], meta: { totalItems: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    render(<UserManagementScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ada Lovelace' }));

    const saveButton = await screen.findByRole('button', { name: 'Save changes' });
    expect(saveButton.hasAttribute('disabled')).toBe(false);

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: ' ' } });
    expect(saveButton.hasAttribute('disabled')).toBe(true);

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    expect(saveButton.hasAttribute('disabled')).toBe(true);
  });

  it('keeps the busy indicator visible until the latest search finishes', async () => {
    let resolveLatest!: (response: Response) => void;
    const fetchMock = vi.fn()
      .mockImplementationOnce((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveLatest = resolve; }));
    vi.stubGlobal('fetch', fetchMock);

    render(<UserManagementScreen />);
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'Ada' } });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('Loading users...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refreshing users...' }).hasAttribute('disabled')).toBe(true);

    await act(async () => {
      resolveLatest(new Response(JSON.stringify({ items: [], meta: { totalItems: 0 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    });

    expect(screen.queryByText('Loading users...')).toBeNull();
    expect(screen.getByText('No users found.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh' }).hasAttribute('disabled')).toBe(false);
  });

  it('saves an edited email address', async () => {
    const userId = '00000000-0000-4000-8000-000000000001';
    const user = {
      id: userId,
      email: 'ada@example.com',
      employeeId: null,
      firstName: 'Ada',
      lastName: 'Lovelace',
      displayName: 'Ada Lovelace',
      jobTitle: null,
      department: null,
      status: 'ACTIVE',
      isEnabled: true,
      emailVerified: true,
      roles: ['RECRUITER'],
      lastLoginAt: null,
    };
    const details = {
      id: userId,
      email: user.email,
      firstName: user.firstName,
      middleName: null,
      lastName: user.lastName,
      mobileNumber: null,
      jobTitle: null,
      department: null,
      roles: ['RECRUITER'],
      isEnabled: true,
      status: 'ACTIVE',
      version: 1,
    };
    let updatedUser: unknown;

    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input.toString();
      if (url.endsWith(`/users/${userId}`) && init?.method === 'PUT') {
        updatedUser = JSON.parse(String(init.body));
        return new Response(null, { status: 204 });
      }
      if (url.endsWith(`/users/${userId}`)) {
        return new Response(JSON.stringify(details), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ items: [user], meta: { totalItems: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    render(<UserManagementScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ada Lovelace' }));
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'ada.new@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updatedUser).toMatchObject({ email: 'ada.new@example.com' }));
  });
});
