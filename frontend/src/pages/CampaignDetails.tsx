import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import toast from 'react-hot-toast';

interface Recipient {
  job_id: number;
  email: string;
  name: string | null;
  status: string;
  sent_at: string | null;
  error: string | null;
  opened_at: string | null;
  clicked_at: string | null;
}

export default function CampaignDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [campaign, setCampaign] = useState<any>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(() => {
    Promise.all([
      api.get(`/api/campaigns/${id}`),
      api.get(`/api/campaigns/${id}/recipients`)
    ])
      .then(([campRes, recRes]) => {
        setCampaign(campRes.data.data);
        setRecipients(recRes.data.data);
      })
      .catch(err => {
        console.error(err);
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchData();
    // Auto-refresh every 5 seconds
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading) return <div className="p-8 text-center"><div className="spinner spinner-lg"></div></div>;
  if (!campaign) return null;

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 24, display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={() => navigate('/campaigns')} className="btn btn-secondary btn-sm">
          ← Back
        </button>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{campaign.name}</h2>
        <span className={`badge badge-${campaign.status === 'done' ? 'green' : campaign.status === 'sending' ? 'blue' : 'yellow'}`}>
          {campaign.status.toUpperCase()}
        </span>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <div className="card-title">Delivery Overview</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16 }}>
          <div style={{ padding: 16, background: 'var(--bg-app)', borderRadius: 8 }}>
            <div className="text-sm text-secondary">Total Recipients</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{campaign.total_recipients}</div>
          </div>
          <div style={{ padding: 16, background: 'var(--bg-app)', borderRadius: 8 }}>
            <div className="text-sm text-secondary">Successfully Sent</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--green)' }}>{campaign.sent_count}</div>
          </div>
          <div style={{ padding: 16, background: 'var(--bg-app)', borderRadius: 8 }}>
            <div className="text-sm text-secondary">Opened</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--blue)' }}>
              {recipients.filter(r => r.opened_at).length}
            </div>
          </div>
          <div style={{ padding: 16, background: 'var(--bg-app)', borderRadius: 8 }}>
            <div className="text-sm text-secondary">Clicked</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--yellow)' }}>
              {recipients.filter(r => r.clicked_at).length}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Recipient Tracking</div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Status</th>
                <th>Sent At</th>
                <th>Opened</th>
                <th>Clicked</th>
              </tr>
            </thead>
            <tbody>
              {recipients.map(r => (
                <tr key={r.job_id}>
                  <td>
                    <div style={{ fontWeight: 500 }}>{r.email}</div>
                    {r.name && <div className="text-xs text-secondary">{r.name}</div>}
                  </td>
                  <td>
                    {r.clicked_at ? (
                      <span className="badge badge-yellow">Clicked</span>
                    ) : r.opened_at ? (
                      <span className="badge badge-blue">Opened</span>
                    ) : r.status === 'sent' ? (
                      <span className="badge badge-green">Sent</span>
                    ) : r.status === 'pending' ? (
                      <span className="badge badge-gray">Pending</span>
                    ) : (
                      <div className="tooltip">
                        <span className="badge badge-red">Failed</span>
                        <span className="tooltip-text">{r.error}</span>
                      </div>
                    )}
                  </td>
                  <td className="text-sm text-secondary">
                    {r.sent_at ? new Date(r.sent_at).toLocaleString() : '-'}
                  </td>
                  <td className="text-sm">
                    {r.opened_at ? (
                      <span style={{color: 'var(--blue)', fontWeight: 500}}>
                        {new Date(r.opened_at).toLocaleTimeString()}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="text-sm">
                    {r.clicked_at ? (
                      <span style={{color: 'var(--yellow)', fontWeight: 500}}>
                        {new Date(r.clicked_at).toLocaleTimeString()}
                      </span>
                    ) : '-'}
                  </td>
                </tr>
              ))}
              {recipients.length === 0 && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 24 }} className="text-secondary">
                    No recipients found for this campaign.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
