import { CheckCircle2, CircleDot, FilePenLine, KeyRound, Power, Search, Send, Trash2, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  assignUserRoles,
  createUser,
  deleteUser,
  fetchUserDetail,
  fetchUserRows,
  resetUserPassword,
  setUserEnabled,
  updateUser,
  type AssignableRoleCode,
  type UserEditDetails,
  type UserSummary,
} from '../../app/api';
import { BusyIndicator, ScreenHeading } from '../shared/ScreenPrimitives';
import './UserManagement.css';

export function CompanyAccessScreen() {
  const [enabled, setEnabled] = useState(true);
  return <><ScreenHeading eyebrow="Super admin controls" title="Company access" description="Control whether HireFlow workspace users can sign in." action="Save changes" /><div className="settings-layout"><section className="panel settings-panel"><div className="setting-row"><div><strong>Allow company login</strong><p>When disabled, all users are signed out and cannot start a new session.</p></div><button className={enabled ? 'toggle on' : 'toggle'} role="switch" aria-checked={enabled} onClick={() => setEnabled(!enabled)}><span /></button></div><div className="setting-row"><div><strong>Require multifactor authentication</strong><p>Ask admins and interview panel members for a second verification step.</p></div><button className="toggle on" role="switch" aria-checked="true"><span /></button></div><div className="setting-row"><div><strong>Invitation auto-expiry</strong><p>New user invites expire after seven days.</p></div><button className="toggle on" role="switch" aria-checked="true"><span /></button></div></section><section className="panel access-summary"><p className="eyebrow">Current status</p><div className={enabled ? 'access-state enabled' : 'access-state disabled'}><CircleDot size={18} /><strong>{enabled ? 'Login enabled' : 'Login disabled'}</strong></div><p>{enabled ? 'Users can access the workspace according to their assigned role.' : 'No company user can access the workspace until login is enabled again.'}</p></section></div></>;
}

/** Mirrors ASSIGNABLE_ROLES in the API's user DTO: SUPER_ADMIN and CANDIDATE can never be granted here. */
const ROLE_OPTIONS: Array<{ code: AssignableRoleCode; label: string; description: string }> = [
  { code: 'COMPANY_ADMIN', label: 'Admin', description: 'Manage workspace settings' },
  { code: 'RECRUITER', label: 'Recruiter', description: 'Manage candidates and roles' },
  { code: 'INTERVIEW_PANEL', label: 'Interview Panel', description: 'Review and score interviews' },
  { code: 'HR', label: 'HR', description: 'Prepare offers and track onboarding' },
];

function roleLabel(code: string): string {
  return ROLE_OPTIONS.find((option) => option.code === code)?.label ?? code;
}

function statusLabel(status: string): string {
  return status.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function UserManagementScreen() {
  const [rows, setRows] = useState<UserSummary[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editingUser, setEditingUser] = useState<UserEditDetails | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [rowError, setRowError] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const reload = () => setReloadToken((token) => token + 1);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetchUserRows(search, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.rows);
        setTotalItems(result.totalItems);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : 'Unable to load users.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, reloadToken]);

  const openEditor = async (userId: string) => {
    setRowError('');
    setEditLoading(true);
    try {
      setEditingUser(await fetchUserDetail(userId));
    } catch (cause: unknown) {
      setRowError(cause instanceof Error ? cause.message : 'Unable to load user details.');
    } finally {
      setEditLoading(false);
    }
  };

  const toggleEnabled = async (row: UserSummary) => {
    setRowError('');
    setBusyUserId(row.id);
    try {
      await setUserEnabled(row.id, !row.isEnabled);
      reload();
    } catch (cause: unknown) {
      setRowError(cause instanceof Error ? cause.message : 'Unable to update user status.');
    } finally {
      setBusyUserId(null);
    }
  };

  const removeUser = async (row: UserSummary) => {
    if (!window.confirm(`Delete ${row.displayName}? This cannot be undone.`)) return;
    setRowError('');
    setBusyUserId(row.id);
    try {
      await deleteUser(row.id);
      reload();
    } catch (cause: unknown) {
      setRowError(cause instanceof Error ? cause.message : 'Unable to delete user.');
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="user-management-screen">
      <ScreenHeading
        eyebrow="Workspace administration"
        title="User management"
        description="Invite teammates and give each person the access they need."
        action="Refresh"
        onAction={reload}
        busyLabel={loading ? 'Refreshing users...' : undefined}
      />
      <div className="admin-layout">
        <section className="panel table-panel users-panel">
          <div className="table-summary">
            <strong>{loading ? 'Workspace users' : `${totalItems} workspace users`}</strong>
            <span>{error ? 'Unable to connect' : loading ? 'Updating user list...' : 'Live from tenant database'}</span>
          </div>
          <div className="search-box">
            <Search size={17} />
            <input aria-label="Search users" placeholder="Search name or email" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          {rowError && <div className="error-message">{rowError}</div>}
          {error ? (
            <div className="error-message">{error}</div>
          ) : (
            <div className="user-list-content" aria-busy={loading}>
              {loading && (
                <div className="user-list-loading">
                  <BusyIndicator label={rows.length > 0 ? 'Refreshing users...' : 'Loading users...'} />
                </div>
              )}
              <div className="user-grid">
                {rows.map((row) => (
                  <UserRow
                    key={row.id}
                    user={row}
                    busy={busyUserId === row.id}
                    onEdit={() => void openEditor(row.id)}
                    onToggleEnabled={() => void toggleEnabled(row)}
                    onDelete={() => void removeUser(row)}
                  />
                ))}
              </div>
              {!loading && rows.length === 0 && <p className="empty-state">No users found.</p>}
            </div>
          )}
        </section>
        <section className="panel form-panel">
          {editLoading ? (
            <div className="user-detail-loading"><BusyIndicator label="Loading user..." /></div>
          ) : editingUser ? (
            <EditUserForm user={editingUser} onCancel={() => setEditingUser(null)} onSaved={() => { setEditingUser(null); reload(); }} />
          ) : (
            <InviteUserForm onCreated={reload} />
          )}
        </section>
      </div>
    </div>
  );
}

function UserRow({ user, busy, onEdit, onToggleEnabled, onDelete }: { user: UserSummary; busy: boolean; onEdit: () => void; onToggleEnabled: () => void; onDelete: () => void }) {
  const initials = user.displayName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase() || '?';
  return (
    <article className="user-card">
      <span className="avatar avatar-teal">{initials}</span>
      <div>
        <strong>{user.displayName}</strong>
        {user.employeeId && <small>{user.employeeId}</small>}
      </div>
      <span className="user-roles">{user.roles.map(roleLabel).join(' · ') || 'No roles assigned'}</span>
      <span className={user.isEnabled ? 'status-pill green' : 'status-pill amber'}>{user.isEnabled ? statusLabel(user.status) : 'Disabled'}</span>
      {busy ? (
        <div className="user-card-busy"><BusyIndicator label="Updating user..." /></div>
      ) : (
        <>
          <button className="icon-button" aria-label={`Edit ${user.displayName}`} title="Edit user" onClick={onEdit}>
            <FilePenLine size={16} />
          </button>
          <button
            className="icon-button"
            aria-label={`${user.isEnabled ? 'Disable' : 'Enable'} ${user.displayName}`}
            title={`${user.isEnabled ? 'Disable' : 'Enable'} user`}
            onClick={onToggleEnabled}
          >
            <Power size={16} />
          </button>
          <button className="icon-button" aria-label={`Delete ${user.displayName}`} title="Delete user" onClick={onDelete}>
            <Trash2 size={16} />
          </button>
        </>
      )}
    </article>
  );
}

function InviteUserForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', employeeId: '', mobileNumber: '', jobTitle: '', department: '' });
  const [roles, setRoles] = useState<AssignableRoleCode[]>(['RECRUITER']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [invitedEmail, setInvitedEmail] = useState('');
  const updateField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const toggleRole = (code: AssignableRoleCode) => setRoles((current) => (current.includes(code) ? current.filter((value) => value !== code) : [...current, code]));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.firstName.trim().length < 1 || form.lastName.trim().length < 1) {
      setError("Enter the person's first and last name.");
      return;
    }
    if (roles.length === 0) {
      setError('Select at least one role.');
      return;
    }
    const invitedEmail = form.email.trim();
    setInvitedEmail(invitedEmail);
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await createUser({
        email: invitedEmail,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
        ...(form.mobileNumber.trim() ? { mobileNumber: form.mobileNumber.trim() } : {}),
        ...(form.jobTitle.trim() ? { jobTitle: form.jobTitle.trim() } : {}),
        ...(form.department.trim() ? { department: form.department.trim() } : {}),
        roleCodes: roles,
      });
      setForm({ firstName: '', lastName: '', email: '', employeeId: '', mobileNumber: '', jobTitle: '', department: '' });
      setRoles(['RECRUITER']);
      setSaved(true);
      onCreated();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to invite user.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">New workspace user</p>
          <h2>Invite a teammate</h2>
        </div>
        <UserPlus size={20} />
      </div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field-label">First name<input className="form-input" required value={form.firstName} onChange={(event) => updateField('firstName', event.target.value)} /></label>
          <label className="field-label">Last name<input className="form-input" required value={form.lastName} onChange={(event) => updateField('lastName', event.target.value)} /></label>
          <label className="field-label">Work email<input className="form-input" type="email" required value={form.email} onChange={(event) => updateField('email', event.target.value)} /></label>
          <label className="field-label">Employee ID<input className="form-input" maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9._/-]*" value={form.employeeId} onChange={(event) => updateField('employeeId', event.target.value)} /></label>
          <label className="field-label">Mobile number<input className="form-input" type="tel" inputMode="tel" pattern="\\+?[0-9][0-9\\s().-]{6,24}" value={form.mobileNumber} onChange={(event) => updateField('mobileNumber', event.target.value)} /></label>
          <label className="field-label">Job title<input className="form-input" value={form.jobTitle} onChange={(event) => updateField('jobTitle', event.target.value)} /></label>
          <label className="field-label">Department<input className="form-input" value={form.department} onChange={(event) => updateField('department', event.target.value)} /></label>
        </div>
        <fieldset className="role-fieldset">
          <legend>Assign roles</legend>
          <p>Select one or more roles. Access can be changed later.</p>
          <div className="role-checks">
            {ROLE_OPTIONS.map((option) => (
              <label className="role-check" key={option.code}>
                <input type="checkbox" checked={roles.includes(option.code)} onChange={() => toggleRole(option.code)} />
                <span>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? <BusyIndicator label="Sending invitation..." /> : <>Send invitation <Send size={16} /></>}
        </button>
        {saved && <div className="success-message"><CheckCircle2 size={17} /> Invitation sent to {invitedEmail || 'the new teammate'}.</div>}
      </form>
    </>
  );
}

function EditUserForm({ user, onCancel, onSaved }: { user: UserEditDetails; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    employeeId: user.employeeId ?? '',
    jobTitle: user.jobTitle ?? '',
    department: user.department ?? '',
    mobileNumber: user.mobileNumber ?? '',
  });
  const [roles, setRoles] = useState<AssignableRoleCode[]>(user.roles);
  const [saving, setSaving] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const updateField = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const toggleRole = (code: AssignableRoleCode) => setRoles((current) => (current.includes(code) ? current.filter((value) => value !== code) : [...current, code]));
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const requiredFieldsFilled = form.email.trim().length > 0
    && emailValid
    && form.firstName.trim().length > 0
    && form.lastName.trim().length > 0
    && roles.length > 0;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (roles.length === 0) {
      setError('Select at least one role.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateUser(user.id, {
        email: form.email.trim().toLowerCase(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(form.employeeId.trim() ? { employeeId: form.employeeId.trim() } : {}),
        ...(form.jobTitle.trim() ? { jobTitle: form.jobTitle.trim() } : {}),
        ...(form.department.trim() ? { department: form.department.trim() } : {}),
        ...(form.mobileNumber.trim() ? { mobileNumber: form.mobileNumber.trim() } : {}),
        version: user.version,
      });
      const rolesChanged = roles.length !== user.roles.length || roles.some((code) => !user.roles.includes(code));
      if (rolesChanged) await assignUserRoles(user.id, roles);
      onSaved();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to update user.');
    } finally {
      setSaving(false);
    }
  };

  const startPasswordReset = async () => {
    setError('');
    setResettingPassword(true);
    try {
      await resetUserPassword(user.id);
      setResetSent(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to start password reset.');
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <>
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Workspace user</p>
          <h2>Edit {user.firstName} {user.lastName}</h2>
        </div>
        <button className="icon-button" aria-label="Close editor" onClick={onCancel}>
          <X size={18} />
        </button>
      </div>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field-label">Email<input className="form-input" type="email" maxLength={254} required value={form.email} onChange={(event) => updateField('email', event.target.value)} /></label>
          <label className="field-label">First name<input className="form-input" required value={form.firstName} onChange={(event) => updateField('firstName', event.target.value)} /></label>
          <label className="field-label">Last name<input className="form-input" required value={form.lastName} onChange={(event) => updateField('lastName', event.target.value)} /></label>
          <label className="field-label">Employee ID<input className="form-input" maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9._/-]*" value={form.employeeId} onChange={(event) => updateField('employeeId', event.target.value)} /></label>
          <label className="field-label">Mobile number<input className="form-input" type="tel" inputMode="tel" pattern="\\+?[0-9][0-9\\s().-]{6,24}" value={form.mobileNumber} onChange={(event) => updateField('mobileNumber', event.target.value)} /></label>
          <label className="field-label">Job title<input className="form-input" value={form.jobTitle} onChange={(event) => updateField('jobTitle', event.target.value)} /></label>
          <label className="field-label">Department<input className="form-input" value={form.department} onChange={(event) => updateField('department', event.target.value)} /></label>
        </div>
        <fieldset className="role-fieldset">
          <legend>Assign roles</legend>
          <div className="role-checks">
            {ROLE_OPTIONS.map((option) => (
              <label className="role-check" key={option.code}>
                <input type="checkbox" checked={roles.includes(option.code)} onChange={() => toggleRole(option.code)} />
                <span>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && <div className="error-message">{error}</div>}
        <div className="form-row user-edit-actions">
          <button className="primary-button" type="submit" disabled={saving || !requiredFieldsFilled}>
            {saving ? <BusyIndicator label="Saving changes..." /> : <span>Save changes</span>}
          </button>
          <button className="secondary-button" type="button" onClick={() => void startPasswordReset()} disabled={saving || resettingPassword}>
            {resettingPassword ? <BusyIndicator label="Sending reset..." /> : <><KeyRound size={16} /><span>Reset password</span></>}
          </button>
        </div>
        {resetSent && <div className="success-message"><CheckCircle2 size={17} /> Password reset started. The user will receive instructions directly.</div>}
      </form>
    </>
  );
}
