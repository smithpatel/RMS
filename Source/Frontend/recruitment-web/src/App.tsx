import { useEffect, useState } from 'react';
import { beginLogin, restoreLogin, signOut } from './app/auth';
import { fetchCompanyBranding, fetchSessionSummary, type CompanyBranding, type SessionSummary } from './app/api';
import { LoginScreen } from './components/auth/LoginScreen';
import { AppShell } from './components/layout/AppShell';
import { CompanyAccessScreen, UserManagementScreen } from './components/screens/AdminScreens';
import { CompanyBrandingScreen } from './components/screens/CompanyBrandingScreen';
import { CandidateInterviewScreen, CandidateProfileScreen } from './components/screens/CandidateScreens';
import { EvaluationScreen } from './components/screens/AssessmentScreens';
import { QuestionSetsScreen } from './components/screens/QuestionSetScreen';
import { CandidateResultsScreen, InterviewLinksScreen, OffersScreen } from './components/screens/HiringScreens';
import { AddCandidateScreen, AddRoleScreen, CandidatesScreen, InterviewsScreen, OverviewScreen, ReportsScreen, RolesScreen } from './components/screens/RecruiterScreens';
import { roleNavigation } from './app/data';
import type { UserRole } from './app/types';
import { BusyIndicator } from './components/shared/ScreenPrimitives';

export function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [role, setRole] = useState<UserRole>('Recruiter');
  const [active, setActive] = useState('Overview');
  const [editingRoleId, setEditingRoleId] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const [restoring, setRestoring] = useState(true);
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [companyBranding, setCompanyBranding] = useState<CompanyBranding | null>(null);
  const [brandingError, setBrandingError] = useState('');

  const applySession = (summary: SessionSummary) => {
    setSession(summary);
    const assignedRoles = summary.roles.map(toUserRole).filter((value): value is UserRole => value !== null);
    const role = assignedRoles[0];
    if (role) {
      setRole(role);
      setActive(roleNavigation[role][0].label);
    }
    if (summary.tenantId) localStorage.setItem('tenantId', summary.tenantId);
  };

  useEffect(() => {
    if (window.location.pathname === '/auth/logout' || localStorage.getItem('loggedOut') === 'true') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('selectedLoginRole');
      localStorage.removeItem('tenantId');
      window.history.replaceState({}, document.title, '/');
      setSession(null);
      setAuthenticated(false);
      setRestoring(false);
      return;
    }

    if (import.meta.env.VITE_AUTH_MODE === 'local' || import.meta.env.MODE === 'test') {
      setRestoring(false);
      return;
    }

    restoreLogin()
      .then(async (user) => {
        if (!user) return;
        localStorage.setItem('accessToken', user.access_token);
        setSession({
          tenantId: null,
          userId: user.profile.sub ?? null,
          displayName: user.profile.name ?? user.profile.email ?? null,
          roles: [],
          subscriptionStatus: 'UNKNOWN',
          planCode: 'UNKNOWN',
        });
        localStorage.removeItem('selectedLoginRole');
        try {
          const summary = await fetchSessionSummary();
          applySession(summary);
          setAuthenticated(true);
        } catch {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('tenantId');
          setSession(null);
          setAuthenticated(false);
        }
      })
      .catch(() => {
        localStorage.removeItem('accessToken');
        setAuthenticated(false);
      })
      .finally(() => setRestoring(false));
  }, []);

  useEffect(() => {
    if (!authenticated || localStorage.getItem('accessToken') === 'local') {
      setCompanyBranding(null);
      setBrandingError('');
      return;
    }

    const controller = new AbortController();
    setBrandingError('');
    fetchCompanyBranding(controller.signal)
      .then(setCompanyBranding)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        setBrandingError(cause instanceof Error ? cause.message : 'Unable to load company branding.');
      });
    return () => controller.abort();
  }, [authenticated]);

  if (window.location.pathname === '/interview') return <CandidateInterviewScreen />;
  if (restoring) return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">Secure session</p>
        <h1>Signing you in</h1>
        <BusyIndicator label="Loading workspace session..." />
      </div>
    </div>
  );
  if (!authenticated) return <LoginScreen onLogin={async (selectedRole) => {
    localStorage.setItem('selectedLoginRole', selectedRole);
    setRole(selectedRole);
    setActive(roleNavigation[selectedRole][0].label);
    if (import.meta.env.VITE_AUTH_MODE === 'local' || import.meta.env.MODE === 'test') {
      localStorage.setItem('accessToken', 'local');
      localStorage.removeItem('selectedLoginRole');
      setSession({ tenantId: null, userId: 'local-user', displayName: 'Jordan', roles: [selectedRole], subscriptionStatus: 'ACTIVE', planCode: 'LOCAL' });
      setAuthenticated(true);
      return;
    }
    await beginLogin();
  }} />;
  const navigation = roleNavigation[role];

  const userId = session?.userId ?? 'Unknown user';
  const userName = session?.displayName ?? userId;
  return <AppShell role={role} active={active} navigation={navigation} userId={userId} userName={userName} subscriptionStatus={session?.subscriptionStatus ?? 'UNKNOWN'} companyName={companyBranding?.displayName ?? 'HireFlow'} companyLogoUrl={companyBranding?.logoUrl ?? null} brandingError={brandingError} onNavigate={setActive} onSignOut={() => {
    setAuthenticated(false);
    setSession(null);
    setCompanyBranding(null);
    setBrandingError('');
    setRole('Recruiter');
    setActive('Overview');
    setEditingRoleId(undefined);
    setQuery('');
    localStorage.removeItem('tenantId');
    void signOut().catch(() => undefined);
  }}>{active === 'Overview' ? <OverviewScreen query={query} setQuery={setQuery} userId={userName} onCreateRole={() => { setEditingRoleId(undefined); setActive('Add role'); }} /> : <Screen active={active} onNavigate={setActive} editingRoleId={editingRoleId} setEditingRoleId={setEditingRoleId} onBrandingChange={setCompanyBranding} />}</AppShell>;
}

function toUserRole(role: string): UserRole | null {
  const roleMap: Record<string, UserRole> = {
    'SUPER ADMIN': 'Super Admin',
    SUPER_ADMIN: 'Super Admin',
    ADMIN: 'Admin',
    COMPANY_ADMIN: 'Admin',
    RECRUITER: 'Recruiter',
    'INTERVIEW PANEL': 'Interview Panel',
    INTERVIEW_PANEL: 'Interview Panel',
    HR: 'HR',
    CANDIDATE: 'Candidate',
  };
  return roleMap[role.toUpperCase()] ?? null;
}

function Screen({ active, onNavigate, editingRoleId, setEditingRoleId, onBrandingChange }: { active: string; onNavigate: (screen: string) => void; editingRoleId?: string; setEditingRoleId: (jobId: string | undefined) => void; onBrandingChange: (branding: CompanyBranding) => void }) {
  if (active === 'Company access') return <CompanyAccessScreen />;
  if (active === 'Company branding') return <CompanyBrandingScreen onBrandingChange={onBrandingChange} />;
  if (active === 'User management') return <UserManagementScreen />;
  if (active === 'Question sets') return <QuestionSetsScreen />;
  if (active === 'Interview links') return <InterviewLinksScreen />;
  if (active === 'Evaluations') return <EvaluationScreen />;
  if (active === 'My interviews') return <EvaluationScreen candidateMode />;
  if (active === 'My interview') return <CandidateInterviewScreen />;
  if (active === 'My profile') return <CandidateProfileScreen />;
  if (active === 'Candidate results') return <CandidateResultsScreen onNavigate={onNavigate} />;
  if (active === 'Offers') return <OffersScreen />;
  if (active === 'Open roles') return <RolesScreen onCreateRole={() => { setEditingRoleId(undefined); onNavigate('Add role'); }} onEditRole={(jobId) => { setEditingRoleId(jobId); onNavigate('Edit role'); }} />;
  if (active === 'Add role' || active === 'Edit role') return <AddRoleScreen jobId={active === 'Edit role' ? editingRoleId : undefined} onBack={() => onNavigate('Open roles')} />;
  if (active === 'Candidates') return <CandidatesScreen onAddCandidate={() => onNavigate('Add candidate')} />;
  if (active === 'Add candidate') return <AddCandidateScreen onBack={() => onNavigate('Candidates')} />;
  if (active === 'Interviews') return <InterviewsScreen />;
  return <ReportsScreen />;
}
