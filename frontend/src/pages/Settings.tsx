import React, { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import api from '../api/client';

/* ── Types ────────────────────────────────────────────────────── */
interface SmtpProfile {
  id: number;
  name: string;
  provider: string;
  host: string;
  port: number;
  secure: number;
  user: string;
  password: string;
  daily_limit: number;
  hourly_limit: number;
  warmup_mode: number;
  is_default: number;
}

const PROVIDER_PRESETS: Record<string, Partial<SmtpProfile>> = {
  gmail:   { host: 'smtp.gmail.com',        port: 587, secure: 0 },
  outlook: { host: 'smtp-mail.outlook.com', port: 587, secure: 0 },
  office365:{ host:'smtp.office365.com',    port: 587, secure: 0 },
  custom:  {},
};

const EMPTY_FORM = {
  name: '', provider: 'gmail', host: 'smtp.gmail.com', port: 587, secure: 0,
  user: '', password: '', daily_limit: 50, hourly_limit: 10,
  warmup_mode: 0, is_default: 0,
};

/* ── Component ────────────────────────────────────────────────── */
export default function Settings() {
  const [profiles, setProfiles] = useState<SmtpProfile[]>([]);
  const [loading, setLoading]   = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing]   = useState<SmtpProfile | null>(null);
  const [form, setForm]         = useState({ ...EMPTY_FORM });
  const [saving, setSaving]     = useState(false);
  const [testingId, setTestingId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  /* ── Fetch ── */
  const fetchProfiles = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/api/smtp');
      setProfiles(res.data.data ?? []);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchProfiles(); }, [fetchProfiles]);

  /* ── Open Modal ── */
  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setModalOpen(true);
  };

  const openEdit = (p: SmtpProfile) => {
    setEditing(p);
    setForm({
      name: p.name, provider: p.provider, host: p.host, port: p.port,
      secure: p.secure, user: p.user, password: '••••••••',
      daily_limit: p.daily_limit, hourly_limit: p.hourly_limit,
      warmup_mode: p.warmup_mode, is_default: p.is_default,
    });
    setModalOpen(true);
  };

  /* ── Provider change auto-fill ── */
  const handleProviderChange = (provider: string) => {
    const preset = PROVIDER_PRESETS[provider] ?? {};
    setForm((f) => ({ ...f, provider, ...preset }));
  };

  /* ── Save ── */
  const handleSave = async () => {
    if (!form.name || !form.host || !form.user) {
      toast.error('Name, host, and email are required.');
      return;
    }
    if (!editing && !form.password) {
      toast.error('Password is required for a new profile.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/api/smtp/${editing.id}`, form);
        toast.success('Profile updated!');
      } else {
        await api.post('/api/smtp', form);
        toast.success('SMTP profile added!');
      }
      setModalOpen(false);
      fetchProfiles();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  /* ── Test Connection ── */
  const handleTest = async (id: number) => {
    setTestingId(id);
    try {
      const res = await api.post(`/api/smtp/${id}/test`);
      if (res.data.success) toast.success('✅ Connection successful!');
      else toast.error(`❌ ${res.data.error}`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setTestingId(null);
    }
  };

  /* ── Delete ── */
  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/api/smtp/${deleteId}`);
      toast.success('Profile deleted.');
      setDeleteId(null);
      fetchProfiles();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  /* ── Provider badge ── */
  const providerBadge = (provider: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      gmail:    { label: 'Gmail',     cls: 'badge-red'    },
      outlook:  { label: 'Outlook',   cls: 'badge-blue'   },
      office365:{ label: 'Office365', cls: 'badge-blue'   },
      custom:   { label: 'Custom',    cls: 'badge-gray'   },
    };
    const m = map[provider] ?? { label: provider, cls: 'badge-gray' };
    return <span className={`badge ${m.cls}`}>{m.label}</span>;
  };

  return (
    <div className="fade-in">
      {/* ── Page Header ── */}
      <div className="flex items-center justify-between" style={{ marginBottom: 28 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.4px' }}>
            SMTP Profiles
          </h2>
          <p className="text-secondary text-sm" style={{ marginTop: 4 }}>
            Manage your email sending accounts. Gmail and Outlook supported.
          </p>
        </div>
        <button id="btn-add-smtp" className="btn btn-primary" onClick={openAdd}>
          + Add Profile
        </button>
      </div>

      {/* ── Gmail Help Banner ── */}
      <div style={{
        background: 'rgba(59,130,246,0.08)',
        border: '1px solid rgba(59,130,246,0.2)',
        borderRadius: 'var(--radius-lg)',
        padding: '14px 18px',
        marginBottom: 20,
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
      }}>
        <span style={{ fontSize: '1.1rem' }}>💡</span>
        <div>
          <div className="text-sm font-semibold" style={{ color: 'var(--blue)', marginBottom: 2 }}>
            Gmail users: use an App Password
          </div>
          <div className="text-xs text-secondary">
            Go to <strong>Google Account → Security → 2-Step Verification → App Passwords</strong>.
            Use that 16-character password here instead of your regular Gmail password.
          </div>
        </div>
      </div>

      {/* ── Profile Cards ── */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <span className="spinner spinner-lg" />
        </div>
      ) : profiles.length === 0 ? (
        <div className="empty-state card">
          <div className="empty-icon">📭</div>
          <div className="empty-title">No SMTP profiles yet</div>
          <div className="empty-desc">Add your first profile to start sending campaigns.</div>
          <button className="btn btn-primary" style={{ marginTop: 8 }} onClick={openAdd}>
            + Add Profile
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {profiles.map((p) => (
            <div key={p.id} className="card" style={{ padding: '18px 24px' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div style={{
                    width: 42, height: 42, borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.2rem', flexShrink: 0,
                  }}>
                    {p.provider === 'gmail' ? '📧' : p.provider === 'outlook' || p.provider === 'office365' ? '📮' : '✉️'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold" style={{ fontSize: '0.95rem' }}>{p.name}</span>
                      {providerBadge(p.provider)}
                      {p.is_default === 1 && <span className="badge badge-purple">Default</span>}
                    </div>
                    <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                      {p.user} · {p.host}:{p.port}
                      &nbsp;·&nbsp;
                      <span style={{ color: 'var(--green)' }}>⬆ {p.daily_limit}/day</span>
                      &nbsp;·&nbsp;
                      <span style={{ color: 'var(--yellow)' }}>⚡ {p.hourly_limit}/hr</span>
                      {p.warmup_mode ? <span style={{ color: 'var(--accent)', marginLeft: 6 }}>🔥 Warmup</span> : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    id={`btn-test-smtp-${p.id}`}
                    className="btn btn-success btn-sm"
                    onClick={() => handleTest(p.id)}
                    disabled={testingId === p.id}
                  >
                    {testingId === p.id ? <><span className="spinner" /> Testing…</> : '⚡ Test'}
                  </button>
                  <button
                    id={`btn-edit-smtp-${p.id}`}
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEdit(p)}
                  >
                    Edit
                  </button>
                  <button
                    id={`btn-delete-smtp-${p.id}`}
                    className="btn btn-danger btn-sm"
                    onClick={() => setDeleteId(p.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Add / Edit Modal ── */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit SMTP Profile' : 'Add SMTP Profile'}
        subtitle="Configure your email sending account"
        size="md"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
            <button
              id="btn-save-smtp"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <><span className="spinner" /> Saving…</> : editing ? 'Save Changes' : 'Add Profile'}
            </button>
          </>
        }
      >
        {/* Provider Selector */}
        <div className="form-group">
          <label className="form-label">Provider</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8 }}>
            {(['gmail','outlook','office365','custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleProviderChange(p)}
                style={{
                  padding: '9px 6px',
                  borderRadius: 'var(--radius-md)',
                  border: `1px solid ${form.provider === p ? 'var(--accent)' : 'var(--border)'}`,
                  background: form.provider === p ? 'var(--accent-soft)' : 'var(--bg-input)',
                  color: form.provider === p ? 'var(--accent)' : 'var(--text-secondary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all var(--dur) var(--ease)',
                  textTransform: 'capitalize',
                }}
              >
                {p === 'office365' ? 'Office365' : p.charAt(0).toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Profile Name <span className="required">*</span></label>
          <input
            id="smtp-name"
            className="form-input"
            placeholder="e.g. My Gmail Account"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">SMTP Host <span className="required">*</span></label>
            <input
              id="smtp-host"
              className="form-input"
              placeholder="smtp.gmail.com"
              value={form.host}
              onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
              disabled={form.provider !== 'custom'}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Port</label>
            <input
              id="smtp-port"
              className="form-input"
              type="number"
              value={form.port}
              onChange={(e) => setForm((f) => ({ ...f, port: Number(e.target.value) }))}
              disabled={form.provider !== 'custom'}
            />
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Email Address <span className="required">*</span></label>
            <input
              id="smtp-user"
              className="form-input"
              type="email"
              placeholder="you@example.com"
              value={form.user}
              onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">
              {form.provider === 'gmail' ? 'App Password' : 'Password'} <span className="required">*</span>
            </label>
            <input
              id="smtp-password"
              className="form-input"
              type="password"
              placeholder={form.provider === 'gmail' ? '16-char app password' : '••••••••'}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>
        </div>

        <div className="divider" />
        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
          🛡️ Anti-Ban Limits
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Daily Limit</label>
            <input
              id="smtp-daily-limit"
              className="form-input"
              type="number"
              min={1}
              value={form.daily_limit}
              onChange={(e) => setForm((f) => ({ ...f, daily_limit: Number(e.target.value) }))}
            />
            <span className="form-hint">Max emails per day via this account</span>
          </div>
          <div className="form-group">
            <label className="form-label">Hourly Limit</label>
            <input
              id="smtp-hourly-limit"
              className="form-input"
              type="number"
              min={1}
              value={form.hourly_limit}
              onChange={(e) => setForm((f) => ({ ...f, hourly_limit: Number(e.target.value) }))}
            />
            <span className="form-hint">Max emails per hour via this account</span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div
            className="toggle-wrapper"
            onClick={() => setForm((f) => ({ ...f, warmup_mode: f.warmup_mode ? 0 : 1 }))}
          >
            <div className={`toggle ${form.warmup_mode ? 'on' : ''}`} />
            <span className="toggle-label">Warm-up mode (gradually increase volume)</span>
          </div>
          <div
            className="toggle-wrapper"
            onClick={() => setForm((f) => ({ ...f, is_default: f.is_default ? 0 : 1 }))}
          >
            <div className={`toggle ${form.is_default ? 'on' : ''}`} />
            <span className="toggle-label">Set as default</span>
          </div>
        </div>
      </Modal>

      {/* ── Delete Confirmation Modal ── */}
      <Modal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        title="Delete SMTP Profile"
        subtitle="This action cannot be undone."
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setDeleteId(null)}>Cancel</button>
            <button id="btn-confirm-delete-smtp" className="btn btn-danger" onClick={handleDelete}>
              Delete
            </button>
          </>
        }
      >
        <div style={{
          background: 'var(--red-soft)', border: '1px solid rgba(239,68,68,0.2)',
          borderRadius: 'var(--radius-md)', padding: '14px 16px',
          fontSize: '0.875rem', color: 'var(--red)',
        }}>
          ⚠️ Deleting this profile will not stop active campaigns that are already using it.
        </div>
      </Modal>
    </div>
  );
}
