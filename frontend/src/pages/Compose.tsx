import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import toast from 'react-hot-toast';
import api from '../api/client';

export default function Compose() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = !!id;

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  
  const [lists, setLists] = useState<any[]>([]);
  const [smtps, setSmtps] = useState<any[]>([]);

  const [form, setForm] = useState({
    name: '',
    subject_a: '',
    subject_b: '',
    ab_split_percent: 50,
    list_id: '',
    smtp_profile_id: '',
    send_delay_min: 3,
    send_delay_max: 10,
  });

  const [enableAB, setEnableAB] = useState(false);

  const editor = useEditor({
    extensions: [StarterKit],
    content: '<p>Hello {{name}},</p><p>Start writing your email here...</p>',
    editorProps: {
      attributes: {
        class: 'tiptap-editor-content',
      },
    },
  });

  useEffect(() => {
    Promise.all([
      api.get('/api/contacts/lists').catch(() => ({ data: { data: [] } })),
      api.get('/api/smtp').catch(() => ({ data: { data: [] } })),
    ]).then(([listsRes, smtpsRes]) => {
      setLists(listsRes.data.data || []);
      setSmtps(smtpsRes.data.data || []);
      
      if (!isEditing) {
        if (listsRes.data.data.length > 0) setForm(f => ({ ...f, list_id: listsRes.data.data[0].id.toString() }));
        if (smtpsRes.data.data.length > 0) setForm(f => ({ ...f, smtp_profile_id: smtpsRes.data.data[0].id.toString() }));
      }
    });

    if (isEditing) {
      api.get(`/api/campaigns/${id}`).then(res => {
        const c = res.data.data;
        setForm({
          name: c.name,
          subject_a: c.subject_a,
          subject_b: c.subject_b || '',
          ab_split_percent: c.ab_split_percent,
          list_id: c.list_id?.toString() || '',
          smtp_profile_id: c.smtp_profile_id?.toString() || '',
          send_delay_min: c.send_delay_min,
          send_delay_max: c.send_delay_max,
        });
        if (c.subject_b) setEnableAB(true);
        if (editor) editor.commands.setContent(c.body_html);
        setLoading(false);
      }).catch(err => {
        toast.error('Failed to load campaign');
        navigate('/campaigns');
      });
    }
  }, [id, isEditing]); // Removed editor dependency to avoid resetting content

  const handleSave = async () => {
    if (!form.name || !form.subject_a || !editor) {
      toast.error('Name, Subject A, and Email Body are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        subject_b: enableAB ? form.subject_b : null,
        body_html: editor.getHTML(),
      };

      if (isEditing) {
        await api.put(`/api/campaigns/${id}`, payload);
        toast.success('Campaign updated!');
      } else {
        await api.post('/api/campaigns', payload);
        toast.success('Campaign created!');
      }
      navigate('/campaigns');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const insertVariable = (variable: string) => {
    editor?.chain().focus().insertContent(`{{${variable}}}`).run();
  };

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><span className="spinner spinner-lg" /></div>;
  }

  return (
    <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 24, alignItems: 'start' }}>
      
      {/* ── LEFT: Editor ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.4px' }}>
            {isEditing ? 'Edit Campaign' : 'Compose Campaign'}
          </h2>
        </div>

        <div className="card" style={{ padding: '24px' }}>
          <div className="form-group mb-4">
            <label className="form-label">Campaign Name <span className="required">*</span></label>
            <input 
              className="form-input" 
              placeholder="e.g. June Newsletter" 
              value={form.name} 
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            />
          </div>

          <div className="divider" />

          <div className="form-group mb-4">
            <div className="flex justify-between items-center">
              <label className="form-label">Subject Line <span className="required">*</span></label>
              <div className="toggle-wrapper" onClick={() => setEnableAB(!enableAB)}>
                <div className={`toggle ${enableAB ? 'on' : ''}`} style={{ width: 30, height: 18 }} />
                <span className="toggle-label text-xs">A/B Testing</span>
              </div>
            </div>
            <input 
              className="form-input" 
              placeholder="Check out our new features!" 
              value={form.subject_a} 
              onChange={e => setForm(f => ({ ...f, subject_a: e.target.value }))}
            />
          </div>

          {enableAB && (
            <div className="form-group mb-4 p-4" style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <label className="form-label mb-0" style={{ color: 'var(--accent)' }}>Subject B (Variant)</label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-secondary">Send to</span>
                  <select 
                    className="form-select" 
                    style={{ padding: '4px 24px 4px 8px', fontSize: '0.75rem' }}
                    value={form.ab_split_percent}
                    onChange={e => setForm(f => ({ ...f, ab_split_percent: Number(e.target.value) }))}
                  >
                    <option value={50}>50%</option>
                    <option value={20}>20%</option>
                    <option value={10}>10%</option>
                  </select>
                  <span className="text-xs text-secondary">of recipients</span>
                </div>
              </div>
              <input 
                className="form-input" 
                placeholder="Alternate subject line to test..." 
                value={form.subject_b} 
                onChange={e => setForm(f => ({ ...f, subject_b: e.target.value }))}
              />
            </div>
          )}

          <div className="divider" />

          <div className="form-group">
            <div className="flex justify-between items-end mb-2">
              <label className="form-label">Email Body</label>
              <div className="flex gap-2">
                <button className="btn btn-secondary btn-sm" onClick={() => insertVariable('name')}>+ Name</button>
                <button className="btn btn-secondary btn-sm" onClick={() => insertVariable('company')}>+ Company</button>
              </div>
            </div>
            
            <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              <div className="toolbar" style={{ background: 'var(--bg-surface)', padding: '8px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 4 }}>
                <button className={`btn btn-sm ${editor?.isActive('bold') ? 'btn-primary' : 'btn-ghost'}`} onClick={() => editor?.chain().focus().toggleBold().run()}>B</button>
                <button className={`btn btn-sm ${editor?.isActive('italic') ? 'btn-primary' : 'btn-ghost'}`} onClick={() => editor?.chain().focus().toggleItalic().run()}>I</button>
                <div style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
                <button className={`btn btn-sm ${editor?.isActive('heading', { level: 2 }) ? 'btn-primary' : 'btn-ghost'}`} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
                <button className={`btn btn-sm ${editor?.isActive('heading', { level: 3 }) ? 'btn-primary' : 'btn-ghost'}`} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}>H3</button>
                <div style={{ width: 1, background: 'var(--border)', margin: '0 4px' }} />
                <button className={`btn btn-sm ${editor?.isActive('bulletList') ? 'btn-primary' : 'btn-ghost'}`} onClick={() => editor?.chain().focus().toggleBulletList().run()}>• List</button>
              </div>
              <EditorContent editor={editor} className="tiptap-container" />
            </div>
          </div>
        </div>
      </div>

      {/* ── RIGHT: Settings Sidebar ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        
        <div className="card">
          <div className="card-header"><div className="card-title">Recipients & Sender</div></div>
          
          <div className="form-group mb-4">
            <label className="form-label">Contact List</label>
            <select 
              className="form-select" 
              value={form.list_id} 
              onChange={e => setForm(f => ({ ...f, list_id: e.target.value }))}
            >
              <option value="">Select a list...</option>
              {lists.map(l => <option key={l.id} value={l.id}>{l.name} ({l.contact_count} contacts)</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Send From (SMTP)</label>
            <select 
              className="form-select" 
              value={form.smtp_profile_id} 
              onChange={e => setForm(f => ({ ...f, smtp_profile_id: e.target.value }))}
            >
              <option value="">Select SMTP profile...</option>
              {smtps.map(s => <option key={s.id} value={s.id}>{s.name} ({s.user})</option>)}
            </select>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Anti-Ban Protection</div>
              <div className="card-subtitle">Randomize delay between sends</div>
            </div>
          </div>
          
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label text-xs">Min Delay (sec)</label>
              <input 
                className="form-input" 
                type="number" 
                min={0}
                value={form.send_delay_min} 
                onChange={e => setForm(f => ({ ...f, send_delay_min: Number(e.target.value) }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label text-xs">Max Delay (sec)</label>
              <input 
                className="form-input" 
                type="number" 
                min={0}
                value={form.send_delay_max} 
                onChange={e => setForm(f => ({ ...f, send_delay_max: Number(e.target.value) }))}
              />
            </div>
          </div>
        </div>

        <button className="btn btn-primary btn-lg w-full" style={{ justifyContent: 'center' }} onClick={handleSave} disabled={saving}>
          {saving ? <><span className="spinner" /> Saving...</> : 'Save Draft'}
        </button>
        <button className="btn btn-ghost w-full" style={{ justifyContent: 'center' }} onClick={() => navigate('/campaigns')}>
          Cancel
        </button>

      </div>

    </div>
  );
}
