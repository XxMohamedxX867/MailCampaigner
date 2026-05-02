import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import api from '../api/client';

interface Campaign {
  id: number;
  name: string;
  subject_a: string;
  subject_b: string | null;
  ab_split_percent: number;
  status: 'draft' | 'sending' | 'paused' | 'done';
  total_recipients: number;
  sent_count: number;
  list_name: string | null;
  smtp_name: string | null;
  created_at: string;
}

const STATUS_BADGES: Record<string, { label: string; cls: string }> = {
  draft:   { label: 'Draft',   cls: 'badge-gray' },
  sending: { label: 'Sending', cls: 'badge-green' },
  paused:  { label: 'Paused',  cls: 'badge-yellow' },
  done:    { label: 'Done',    cls: 'badge-blue' },
};

export default function Campaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const navigate = useNavigate();

  const fetchCampaigns = useCallback(async () => {
    try {
      const res = await api.get('/api/campaigns');
      setCampaigns(res.data.data ?? []);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCampaigns();
    
    // Poll every 5s if any campaign is 'sending'
    const hasSending = campaigns.some(c => c.status === 'sending');
    let interval: any;
    if (hasSending) {
      interval = setInterval(fetchCampaigns, 5000);
    }
    return () => clearInterval(interval);
  }, [fetchCampaigns, campaigns]);

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/api/campaigns/${deleteId}`);
      toast.success('Campaign deleted.');
      setDeleteId(null);
      fetchCampaigns();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const handleAction = async (id: number, action: 'start' | 'pause' | 'resume') => {
    try {
      const res = await api.post(`/api/campaigns/${id}/${action}`);
      if (action === 'start') {
        toast.success(`Started sending to ${res.data.total_recipients} contacts!`);
      } else {
        toast.success(`Campaign ${action}d.`);
      }
      fetchCampaigns();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="fade-in">
      <div className="flex items-center justify-between" style={{ marginBottom: 28 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.4px' }}>Campaigns</h2>
          <p className="text-secondary text-sm" style={{ marginTop: 4 }}>
            Create and manage your email campaigns.
          </p>
        </div>
        <Link to="/campaigns/compose" className="btn btn-primary">
          + New Campaign
        </Link>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <span className="spinner spinner-lg" />
        </div>
      ) : campaigns.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">✉️</div>
            <div className="empty-title">No campaigns yet</div>
            <div className="empty-desc">Create your first email campaign to get started.</div>
            <Link to="/campaigns/compose" className="btn btn-primary" style={{ marginTop: 8 }}>
              + New Campaign
            </Link>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {campaigns.map((c) => {
            const badge = STATUS_BADGES[c.status] || STATUS_BADGES.draft;
            const progress = c.total_recipients > 0 ? Math.round((c.sent_count / c.total_recipients) * 100) : 0;
            
            return (
              <div key={c.id} className="card" style={{ padding: '18px 24px' }}>
                <div className="flex items-start justify-between">
                  <div style={{ flex: 1 }}>
                    <div className="flex items-center gap-3">
                      <Link to={`/campaigns/${c.id}`} style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', textDecoration: 'none' }}>
                        {c.name}
                      </Link>
                      <span className={`badge ${badge.cls}`}>{badge.label}</span>
                      {c.subject_b && <span className="badge badge-purple">A/B Testing</span>}
                    </div>
                    
                    <div className="text-sm text-secondary" style={{ marginTop: 6 }}>
                      <div><strong style={{ color: 'var(--text-primary)' }}>Subject A:</strong> {c.subject_a}</div>
                      {c.subject_b && <div><strong style={{ color: 'var(--text-primary)' }}>Subject B:</strong> {c.subject_b}</div>}
                    </div>
                    
                    <div className="text-xs text-muted" style={{ marginTop: 12, display: 'flex', gap: '16px' }}>
                      <span><strong>List:</strong> {c.list_name || 'None selected'}</span>
                      <span><strong>SMTP:</strong> {c.smtp_name || 'None selected'}</span>
                      <span><strong>Created:</strong> {new Date(c.created_at).toLocaleDateString()}</span>
                    </div>

                    {(c.status === 'sending' || c.status === 'paused' || c.status === 'done') && (
                      <div style={{ marginTop: 16, maxWidth: 400 }}>
                        <div className="flex items-center justify-between text-xs text-secondary mb-4">
                          <span>Progress: {c.sent_count} / {c.total_recipients}</span>
                          <span>{progress}%</span>
                        </div>
                        <div className="progress-bar">
                          <div 
                            className="progress-fill" 
                            style={{ 
                              width: `${progress}%`,
                              background: c.status === 'paused' ? 'var(--yellow)' : 'linear-gradient(90deg, var(--accent), #a78bfa)'
                            }} 
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    {c.status === 'draft' && (
                      <>
                        <button className="btn btn-success btn-sm" onClick={() => handleAction(c.id, 'start')}>
                          🚀 Start Sending
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/campaigns/compose/${c.id}`)}>
                          ✏️ Edit
                        </button>
                      </>
                    )}
                    {c.status === 'sending' && (
                      <button className="btn btn-secondary btn-sm" onClick={() => handleAction(c.id, 'pause')} style={{ color: 'var(--yellow)' }}>
                        ⏸ Pause
                      </button>
                    )}
                    {c.status === 'paused' && (
                      <button className="btn btn-secondary btn-sm" onClick={() => handleAction(c.id, 'resume')} style={{ color: 'var(--green)' }}>
                        ▶ Resume
                      </button>
                    )}
                    {(c.status === 'draft' || c.status === 'done') && (
                      <button className="btn btn-danger btn-sm" onClick={() => setDeleteId(c.id)}>
                        🗑️ Delete
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        title="Delete Campaign"
        subtitle="This action cannot be undone."
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setDeleteId(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={handleDelete}>Delete</button>
          </>
        }
      >
        <div className="text-sm text-secondary">
          All data related to this campaign, including tracking statistics, will be permanently removed.
        </div>
      </Modal>
    </div>
  );
}
