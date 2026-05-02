import React, { useEffect, useState } from 'react';
import api from '../api/client';

interface Stats {
  totalCampaigns: number;
  totalContacts: number;
  totalSent: number;
  totalOpened: number;
  totalClicked: number;
  openRate: number;
  clickRate: number;
  recentCampaigns: {
    id: number;
    name: string;
    status: string;
    sent_count: number;
    total_recipients: number;
    created_at: string;
  }[];
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/api/analytics/dashboard').then((res) => {
      setStats(res.data.data);
    }).catch(err => console.error('Dashboard load error:', err))
    .finally(() => setLoading(false));
  }, []);

  const statCards = [
    { label: 'Total Sent',    value: stats?.totalSent    ?? 0, icon: '📤', color: 'var(--accent)',  soft: 'var(--accent-soft)'  },
    { label: 'Total Contacts',value: stats?.totalContacts ?? 0, icon: '👥', color: 'var(--blue)',    soft: 'var(--blue-soft)'    },
    { label: 'Opened',        value: stats?.totalOpened   ?? 0, icon: '👁', color: 'var(--green)',   soft: 'var(--green-soft)'   },
    { label: 'Clicked',       value: stats?.totalClicked  ?? 0, icon: '🖱️', color: 'var(--yellow)',  soft: 'var(--yellow-soft)'  },
  ];

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 28 }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.5px' }}>
          Welcome back 👋
        </h2>
        <p className="text-secondary text-sm" style={{ marginTop: 4 }}>
          Here's an overview of your email campaigns.
        </p>
      </div>

      {/* Stat Cards */}
      <div className="stat-grid">
        {statCards.map((s) => (
          <div
            key={s.label}
            className="stat-card"
            style={{ '--stat-color': s.color, '--stat-soft': s.soft } as React.CSSProperties}
          >
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-label">{s.label}</div>
            {loading ? (
              <div className="spinner" style={{ marginTop: 4 }} />
            ) : (
              <div className="stat-value">{s.value.toLocaleString()}</div>
            )}
          </div>
        ))}
      </div>

      {/* Open / Click Rate */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Open Rate</div>
              <div className="card-subtitle">Across all campaigns</div>
            </div>
            <span className="badge badge-green">↑ Live</span>
          </div>
          <div style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--green)', letterSpacing: '-1px' }}>
            {loading ? <span className="spinner spinner-lg" /> : `${stats?.openRate ?? 0}%`}
          </div>
          <div className="progress-bar" style={{ marginTop: 12 }}>
            <div className="progress-fill" style={{ width: `${stats?.openRate ?? 0}%`, background: 'linear-gradient(90deg,var(--green),#4ade80)' }} />
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Click Rate</div>
              <div className="card-subtitle">Across all campaigns</div>
            </div>
            <span className="badge badge-blue">↑ Live</span>
          </div>
          <div style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--blue)', letterSpacing: '-1px' }}>
            {loading ? <span className="spinner spinner-lg" /> : `${stats?.clickRate ?? 0}%`}
          </div>
          <div className="progress-bar" style={{ marginTop: 12 }}>
            <div className="progress-fill" style={{ width: `${stats?.clickRate ?? 0}%`, background: 'linear-gradient(90deg,var(--blue),#60a5fa)' }} />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">Quick Actions</div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <a href="/campaigns" className="btn btn-primary">✉️ New Campaign</a>
          <a href="/contacts"  className="btn btn-secondary">👥 Import Contacts</a>
          <a href="/settings"  className="btn btn-secondary">⚙️ Configure SMTP</a>
          <a href="/analytics" className="btn btn-secondary">📊 View Analytics</a>
        </div>
      </div>

      {/* Getting Started Checklist */}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-header">
          <div className="card-title">🚀 Getting Started</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {[
            { done: false, label: 'Add an SMTP profile', link: '/settings',  hint: 'Connect Gmail or your custom domain' },
            { done: false, label: 'Import your contacts', link: '/contacts', hint: 'Upload a CSV file or add manually' },
            { done: false, label: 'Create a campaign',    link: '/campaigns',hint: 'Write your email and choose recipients' },
          ].map((item) => (
            <div
              key={item.label}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 16px',
                background: 'var(--bg-surface)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{
                width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                border: '2px solid var(--border)',
                background: item.done ? 'var(--green)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontSize: '0.7rem',
              }}>
                {item.done ? '✓' : ''}
              </div>
              <div style={{ flex: 1 }}>
                <div className="text-sm font-semibold">{item.label}</div>
                <div className="text-xs text-muted">{item.hint}</div>
              </div>
              <a href={item.link} className="btn btn-secondary btn-sm">Go →</a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
