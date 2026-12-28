import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

async function signInAs(role: string) {
  await waitFor(() => expect(screen.queryByLabelText('Sign in as') || screen.queryByRole('button', { name: /Sign out/i })).toBeTruthy());
  const roleSelect = screen.queryByLabelText('Sign in as');
  if (!roleSelect) return;
  fireEvent.change(roleSelect, { target: { value: role } });
  fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));
}

describe('recruiter dashboard', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [], meta: { totalItems: 184 } }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
  });

  describe('login defaults', () => {
    it('opens either the configured local workspace or the login screen', async () => {
      render(<App />);

      await waitFor(() => expect(screen.queryByLabelText('Sign in as') || screen.queryByRole('button', { name: /Sign out/i })).toBeTruthy());
      if (screen.queryByLabelText('Sign in as')) {
        expect(screen.getByLabelText('Work email')).toHaveProperty('value', 'superadmin@example.com');
        expect(screen.getByLabelText('Password')).toHaveProperty('value', 'superAdmin@123456');
        expect(screen.getByLabelText('Sign in as')).toHaveProperty('value', 'Super Admin');
      } else {
        expect(screen.getByText('Good morning, Jordan')).toBeTruthy();
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders the overview and filters roles', async () => {
    render(<App />);
    await signInAs('Recruiter');
    expect(screen.getByText('Good morning, Jordan')).toBeTruthy();
    const search = screen.getByPlaceholderText('Search roles or teams');
    fireEvent.change(search, { target: { value: 'Platform' } });
    expect(screen.getByText('Platform Engineer')).toBeTruthy();
    expect(screen.queryByText('Senior Product Designer')).toBeNull();
  });

  it('publishes draft roles from the dashboard role grid', async () => {
    const fetchMock = vi.mocked(fetch);
    let published = false;
    fetchMock.mockImplementation(async (input, init) => {
      const url = input.toString();
      if (url.includes('/jobs/') && init?.method === 'PATCH') {
        published = true;
        return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/jobs?')) {
        return new Response(JSON.stringify({
          items: [{
            id: 'draft-role-id',
            jobReferenceNumber: 'JOB-001',
            jobTitle: 'Draft Engineer',
            department: 'Engineering',
            workMode: 'REMOTE',
            jobStatus: published ? 'OPEN' : 'DRAFT',
            locationCity: 'Remote',
            applicationCount: 0,
            openingDate: null,
            recruiters: [{
              userId: '00000000-0000-4000-8000-000000000001',
              displayName: 'Avery Stone',
              email: 'avery@example.com',
              isPrimary: true,
            }],
          }],
          meta: { totalItems: 1 },
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/reports/dashboard')) {
        return new Response(JSON.stringify({
          generatedAt: '2026-11-10T00:00:00.000Z',
          summary: { candidates: 0, openJobs: published ? 1 : 0, interviewsThisWeek: 0 },
          pipeline: [],
          interviews: [],
          offers: [],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ items: [], meta: { totalItems: 184 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<App />);
    await signInAs('Recruiter');

    const publishButton = await screen.findByRole('button', { name: 'Publish Draft Engineer' });
    expect(screen.getByText('Recruiters: Avery Stone')).toBeTruthy();
    expect(publishButton.getAttribute('title')).toBe('Publish Draft Engineer');
    fireEvent.click(publishButton);

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => url.toString().endsWith('/jobs/draft-role-id/status') && init?.method === 'PATCH')).toBe(true));
    const publishRequest = fetchMock.mock.calls.find(([url, init]) => url.toString().endsWith('/jobs/draft-role-id/status') && init?.method === 'PATCH');
    expect(JSON.parse(String(publishRequest?.[1]?.body))).toEqual({ jobStatus: 'OPEN' });
    expect(screen.queryByRole('button', { name: 'Publish Draft Engineer' })).toBeNull();
    expect(screen.getByText('Open', { selector: '.status-pill' })).toBeTruthy();
  });

  it('opens and submits the create role view from the overview', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async (input, init) => {
      const url = input.toString();
      if (url.endsWith('/jobs/assignable-recruiters')) {
        return new Response(JSON.stringify([{
          userId: '00000000-0000-4000-8000-000000000001',
          displayName: 'Avery Stone',
          email: 'avery@example.com',
        }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.endsWith('/jobs') && init?.method === 'POST') {
        return new Response(JSON.stringify({}), { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/reports/dashboard')) {
        return new Response(JSON.stringify({
          generatedAt: '2026-11-10T00:00:00.000Z',
          summary: { candidates: 0, openJobs: 0, interviewsThisWeek: 0 },
          pipeline: [],
          interviews: [],
          offers: [],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ items: [], meta: { totalItems: 184 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    render(<App />);
    await signInAs('Recruiter');
    fireEvent.click(screen.getByRole('button', { name: /Create a role/i }));

    expect(screen.getByRole('heading', { name: 'Create a role' })).toBeTruthy();
    fireEvent.click(await screen.findByLabelText('Avery Stone (avery@example.com)'));
    fireEvent.change(screen.getByLabelText('Role title'), { target: { value: 'Senior Platform Engineer' } });
    fireEvent.change(screen.getByLabelText('Minimum experience (years)'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Build reliable platform services for our hiring team.' } });
    fireEvent.submit(screen.getByLabelText('Role title').closest('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText('Role created successfully.')).toBeTruthy());
    const createRequest = fetchMock.mock.calls.find(([url, init]) => url.toString().endsWith('/jobs') && init?.method === 'POST');
    expect(createRequest).toBeTruthy();
    expect(JSON.parse(String(createRequest?.[1]?.body))).toMatchObject({
      jobTitle: 'Senior Platform Engineer',
      minExperienceYears: 3,
      description: 'Build reliable platform services for our hiring team.',
      numberOfPositions: 1,
      recruiterUserIds: ['00000000-0000-4000-8000-000000000001'],
    });
  });

  it('changes the active navigation view', async () => {
    render(<App />);
    await signInAs('Recruiter');
    fireEvent.click(screen.getByRole('button', { name: /Candidates/i }));
    expect(screen.getByText('Workspace /')).toBeTruthy();
    expect(screen.getByText('Candidates', { selector: 'strong' })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('184 active candidates')).toBeTruthy());
  });

  it('renders a working screen for every primary navigation item', async () => {
    render(<App />);
    await signInAs('Recruiter');
    fireEvent.click(screen.getByRole('button', { name: /Open roles/i }));
    expect(screen.getByRole('heading', { name: 'Open roles' })).toBeTruthy();
    expect(screen.getByText('12 open roles')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Interview links/i }));
    expect(screen.getByRole('heading', { name: 'Interview links' })).toBeTruthy();
    expect(screen.getByText('Recent invitations')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reports/i }));
    expect(screen.getByRole('heading', { name: 'Reports' })).toBeTruthy();
    expect(screen.getByText('Candidate flow')).toBeTruthy();
  });

  it('starts the candidate interview and only shows timers for timed questions', async () => {
    localStorage.setItem('localRole', 'Candidate');
    render(<App />);
    await signInAs('Candidate');
    await waitFor(() => expect(screen.getByText('Before you begin')).toBeTruthy());
    expect(screen.queryByText('remaining')).toBeNull();

    fireEvent.click(screen.getByLabelText(/Do not refresh this page/i));
    fireEvent.click(screen.getByRole('button', { name: /Start interview/i }));
    expect(screen.getByText('Question 1 of 4')).toBeTruthy();
    expect(screen.queryByText('remaining')).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('Write your response here...'), { target: { value: 'My answer' } });
    fireEvent.click(screen.getByRole('button', { name: /Next question/i }));
    expect(screen.getByText('Question 2 of 4')).toBeTruthy();
    expect(screen.getByText('remaining')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Question 1, answered/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Question 3, unanswered/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Question 4, unanswered/i }));
    expect(screen.getByRole('button', { name: /Start recording/i })).toBeTruthy();
  });
});
