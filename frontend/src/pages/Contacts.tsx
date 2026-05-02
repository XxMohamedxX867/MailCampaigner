import React, { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import api from '../api/client';

/* ── Types ── */
interface ContactList { id: number; name: string; description: string; contact_count: number; created_at: string; }
interface Contact {
  id: number; list_id: number; email: string; name: string;
  custom_fields: string; subscribed: number; verified: number;
  bounce_count: number; created_at: string;
}

const VERIFIED_LABELS: Record<number, { label: string; cls: string }> = {
  0: { label: 'Unchecked', cls: 'badge-gray'   },
  1: { label: 'Valid',     cls: 'badge-green'  },
  2: { label: 'Invalid',   cls: 'badge-red'    },
  3: { label: 'Unknown',   cls: 'badge-yellow' },
};

/* ── Component ── */
export default function Contacts() {
  const [lists, setLists]               = useState<ContactList[]>([]);
  const [selectedList, setSelectedList] = useState<ContactList | null>(null);
  const [contacts, setContacts]         = useState<Contact[]>([]);
  const [total, setTotal]               = useState(0);
  const [page, setPage]                 = useState(1);
  const [search, setSearch]             = useState('');
  const [loading, setLoading]           = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [verifying, setVerifying]       = useState(false);

  /* List modals */
  const [listModalOpen, setListModalOpen]   = useState(false);
  const [editingList, setEditingList]       = useState<ContactList | null>(null);
  const [listForm, setListForm]             = useState({ name: '', description: '' });
  const [deleteListId, setDeleteListId]     = useState<number | null>(null);

  /* Contact modals */
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactForm, setContactForm]           = useState({ email: '', name: '' });
  const [saving, setSaving]                     = useState(false);
  const [deleteContactId, setDeleteContactId]   = useState<number | null>(null);

  /* CSV Import */
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile]           = useState<File | null>(null);
  const [importing, setImporting]             = useState(false);
  const [dragOver, setDragOver]               = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const LIMIT = 50;

  /* ── Fetch Lists ── */
  const fetchLists = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/contacts/lists');
      const data: ContactList[] = res.data.data ?? [];
      setLists(data);
      if (!selectedList && data.length > 0) setSelectedList(data[0]);
    } catch (e: any) { toast.error(e.message); }
    finally { setLoading(false); }
  }, [selectedList]);

  /* ── Fetch Contacts ── */
  const fetchContacts = useCallback(async () => {
    if (!selectedList) return;
    setLoadingContacts(true);
    try {
      const res = await api.get(`/api/contacts/${selectedList.id}`, {
        params: { page, limit: LIMIT, search },
      });
      setContacts(res.data.data ?? []);
      setTotal(res.data.total ?? 0);
    } catch (e: any) { toast.error(e.message); }
    finally { setLoadingContacts(false); }
  }, [selectedList, page, search]);

  useEffect(() => { fetchLists(); }, []);
  useEffect(() => { fetchContacts(); }, [fetchContacts]);

  /* ── List CRUD ── */
  const openAddList = () => { setEditingList(null); setListForm({ name: '', description: '' }); setListModalOpen(true); };
  const openEditList = (l: ContactList) => { setEditingList(l); setListForm({ name: l.name, description: l.description }); setListModalOpen(true); };

  const saveList = async () => {
    if (!listForm.name.trim()) { toast.error('List name is required.'); return; }
    setSaving(true);
    try {
      if (editingList) {
        await api.put(`/api/contacts/lists/${editingList.id}`, listForm);
        toast.success('List updated.');
      } else {
        const res = await api.post('/api/contacts/lists', listForm);
        setSelectedList(res.data.data);
        toast.success('List created!');
      }
      setListModalOpen(false);
      fetchLists();
    } catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  };

  const deleteList = async () => {
    if (!deleteListId) return;
    try {
      await api.delete(`/api/contacts/lists/${deleteListId}`);
      toast.success('List deleted.');
      setDeleteListId(null);
      if (selectedList?.id === deleteListId) setSelectedList(null);
      fetchLists();
    } catch (e: any) { toast.error(e.message); }
  };

  /* ── Contact CRUD ── */
  const saveContact = async () => {
    if (!contactForm.email.trim()) { toast.error('Email is required.'); return; }
    if (!selectedList) { toast.error('Select a list first.'); return; }
    setSaving(true);
    try {
      await api.post(`/api/contacts/${selectedList.id}`, contactForm);
      toast.success('Contact added!');
      setContactModalOpen(false);
      setContactForm({ email: '', name: '' });
      fetchContacts();
      fetchLists();
    } catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  };

  const deleteContact = async () => {
    if (!deleteContactId) return;
    try {
      await api.delete(`/api/contacts/${deleteContactId}`);
      toast.success('Contact removed.');
      setDeleteContactId(null);
      fetchContacts();
      fetchLists();
    } catch (e: any) { toast.error(e.message); }
  };

  const toggleSubscribe = async (c: Contact) => {
    try {
      await api.put(`/api/contacts/${c.id}/unsubscribe`);
      toast.success(c.subscribed ? 'Unsubscribed.' : 'Resubscribed.');
      fetchContacts();
    } catch (e: any) { toast.error(e.message); }
  };

  /* ── CSV Import ── */
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setImportFile(file);
  };

  const handleImport = async () => {
    if (!importFile || !selectedList) return;
    setImporting(true);
    const formData = new FormData();
    formData.append('file', importFile);
    try {
      const res = await api.post(`/api/contacts/${selectedList.id}/import`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { imported, skipped } = res.data;
      toast.success(`✅ Imported ${imported} contacts${skipped ? `, skipped ${skipped}` : ''}.`);
      setImportModalOpen(false);
      setImportFile(null);
      fetchContacts();
      fetchLists();
    } catch (e: any) { toast.error(e.message); }
    finally { setImporting(false); }
  };

  /* ── Bulk Verify ── */
  const handleVerify = async () => {
    if (!selectedList) return;
    setVerifying(true);
    toast('🔍 Verifying emails… this may take a moment.', { duration: 5000 });
    try {
      const res = await api.post(`/api/contacts/${selectedList.id}/verify`);
      const { summary } = res.data;
      toast.success(`Done! ✅ Valid: ${summary.valid}  ❌ Invalid: ${summary.invalid}  ❓ Unknown: ${summary.unknown}`);
      fetchContacts();
    } catch (e: any) { toast.error(e.message); }
    finally { setVerifying(false); }
  };

  /* ── Render ── */
  return (
    <div className="fade-in" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 20, alignItems: 'start' }}>

      {/* ── LEFT: Lists Panel ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 16px 12px', borderBottom: '1px solid var(--border)' }}>
          <div className="flex items-center justify-between">
            <span className="card-title" style={{ fontSize: '0.9rem' }}>📋 Contact Lists</span>
            <button id="btn-add-list" className="btn btn-primary btn-sm" onClick={openAddList}>+</button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 24, textAlign: 'center' }}><span className="spinner" /></div>
        ) : lists.length === 0 ? (
          <div className="empty-state" style={{ padding: '32px 16px' }}>
            <div className="empty-icon">📂</div>
            <div className="empty-title" style={{ fontSize: '0.85rem' }}>No lists yet</div>
            <button className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={openAddList}>Create List</button>
          </div>
        ) : (
          <div style={{ padding: '8px 0' }}>
            {lists.map((l) => (
              <div
                key={l.id}
                onClick={() => { setSelectedList(l); setPage(1); setSearch(''); }}
                style={{
                  padding: '10px 16px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: selectedList?.id === l.id ? 'var(--accent-soft)' : 'transparent',
                  borderLeft: selectedList?.id === l.id ? '3px solid var(--accent)' : '3px solid transparent',
                  transition: 'all var(--dur) var(--ease)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="text-sm font-semibold truncate"
                    style={{ color: selectedList?.id === l.id ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {l.name}
                  </div>
                  <div className="text-xs text-muted">{l.contact_count ?? 0} contacts</div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Edit list"
                    onClick={(e) => { e.stopPropagation(); openEditList(l); }}
                  >✏️</button>
                  <button
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Delete list"
                    onClick={(e) => { e.stopPropagation(); setDeleteListId(l.id); }}
                  >🗑️</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── RIGHT: Contacts Panel ── */}
      <div>
        {!selectedList ? (
          <div className="card">
            <div className="empty-state">
              <div className="empty-icon">👈</div>
              <div className="empty-title">Select a list</div>
              <div className="empty-desc">Choose a contact list from the left panel, or create a new one.</div>
            </div>
          </div>
        ) : (
          <>
            {/* Contacts Header */}
            <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{selectedList.name}</h3>
                <div className="text-xs text-secondary" style={{ marginTop: 2 }}>
                  {total.toLocaleString()} contacts
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="search-bar">
                  <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                  <input
                    id="contact-search"
                    placeholder="Search contacts…"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  />
                </div>
                <button
                  id="btn-verify-contacts"
                  className="btn btn-secondary btn-sm"
                  onClick={handleVerify}
                  disabled={verifying}
                >
                  {verifying ? <><span className="spinner" /> Verifying…</> : '🔍 Verify Emails'}
                </button>
                <button
                  id="btn-import-csv"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setImportModalOpen(true)}
                >
                  📥 Import CSV
                </button>
                <button
                  id="btn-add-contact"
                  className="btn btn-primary btn-sm"
                  onClick={() => { setContactForm({ email: '', name: '' }); setContactModalOpen(true); }}
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Contacts Table */}
            {loadingContacts ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
                <span className="spinner spinner-lg" />
              </div>
            ) : contacts.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <div className="empty-icon">📭</div>
                  <div className="empty-title">{search ? 'No contacts match your search' : 'No contacts yet'}</div>
                  <div className="empty-desc">
                    {search ? 'Try a different search term.' : 'Add contacts manually or import a CSV file.'}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Name</th>
                        <th>Status</th>
                        <th>Verified</th>
                        <th>Bounces</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contacts.map((c) => {
                        const vInfo = VERIFIED_LABELS[c.verified] ?? VERIFIED_LABELS[0];
                        return (
                          <tr key={c.id}>
                            <td>
                              <div className="flex items-center gap-2">
                                <div style={{
                                  width: 28, height: 28, borderRadius: '50%',
                                  background: 'var(--accent-soft)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: '0.7rem', fontWeight: 700, color: 'var(--accent)', flexShrink: 0,
                                }}>
                                  {(c.name || c.email)[0].toUpperCase()}
                                </div>
                                <span className="truncate" style={{ maxWidth: 200 }}>{c.email}</span>
                              </div>
                            </td>
                            <td className="text-secondary">{c.name || '—'}</td>
                            <td>
                              <span className={`badge ${c.subscribed ? 'badge-green' : 'badge-red'}`}>
                                {c.subscribed ? 'Subscribed' : 'Unsubscribed'}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${vInfo.cls}`}>{vInfo.label}</span>
                            </td>
                            <td>
                              {c.bounce_count > 0 ? (
                                <span className="badge badge-red">{c.bounce_count}</span>
                              ) : (
                                <span className="text-muted">0</span>
                              )}
                            </td>
                            <td>
                              <div className="flex items-center gap-1">
                                <button
                                  className={`btn btn-sm ${c.subscribed ? 'btn-ghost' : 'btn-success'}`}
                                  title={c.subscribed ? 'Unsubscribe' : 'Resubscribe'}
                                  onClick={() => toggleSubscribe(c)}
                                >
                                  {c.subscribed ? '🚫' : '✅'}
                                </button>
                                <button
                                  className="btn btn-danger btn-sm"
                                  onClick={() => setDeleteContactId(c.id)}
                                >
                                  🗑️
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {total > LIMIT && (
                  <div className="flex items-center justify-between" style={{ marginTop: 14 }}>
                    <div className="text-xs text-muted">
                      Showing {((page - 1) * LIMIT) + 1}–{Math.min(page * LIMIT, total)} of {total}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => p - 1)}
                      >← Prev</button>
                      <span className="text-sm text-secondary">Page {page}</span>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={page * LIMIT >= total}
                        onClick={() => setPage((p) => p + 1)}
                      >Next →</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* ── Modal: Create/Edit List ── */}
      <Modal
        isOpen={listModalOpen}
        onClose={() => setListModalOpen(false)}
        title={editingList ? 'Edit List' : 'Create Contact List'}
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setListModalOpen(false)}>Cancel</button>
            <button id="btn-save-list" className="btn btn-primary" onClick={saveList} disabled={saving}>
              {saving ? <><span className="spinner" /> Saving…</> : editingList ? 'Save' : 'Create'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">List Name <span className="required">*</span></label>
          <input
            id="list-name"
            className="form-input"
            placeholder="e.g. Newsletter Subscribers"
            value={listForm.name}
            onChange={(e) => setListForm((f) => ({ ...f, name: e.target.value }))}
            autoFocus
          />
        </div>
        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea
            id="list-description"
            className="form-textarea"
            placeholder="Optional description…"
            value={listForm.description}
            onChange={(e) => setListForm((f) => ({ ...f, description: e.target.value }))}
            rows={2}
          />
        </div>
      </Modal>

      {/* ── Modal: Add Contact ── */}
      <Modal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        title="Add Contact"
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setContactModalOpen(false)}>Cancel</button>
            <button id="btn-save-contact" className="btn btn-primary" onClick={saveContact} disabled={saving}>
              {saving ? <><span className="spinner" /> Adding…</> : 'Add Contact'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Email Address <span className="required">*</span></label>
          <input
            id="contact-email"
            className="form-input"
            type="email"
            placeholder="contact@example.com"
            value={contactForm.email}
            onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
            autoFocus
          />
        </div>
        <div className="form-group">
          <label className="form-label">Name</label>
          <input
            id="contact-name"
            className="form-input"
            placeholder="John Doe"
            value={contactForm.name}
            onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>
      </Modal>

      {/* ── Modal: CSV Import ── */}
      <Modal
        isOpen={importModalOpen}
        onClose={() => { setImportModalOpen(false); setImportFile(null); }}
        title="Import Contacts from CSV"
        subtitle={`Into: ${selectedList?.name}`}
        size="md"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => { setImportModalOpen(false); setImportFile(null); }}>Cancel</button>
            <button
              id="btn-confirm-import"
              className="btn btn-primary"
              onClick={handleImport}
              disabled={!importFile || importing}
            >
              {importing ? <><span className="spinner" /> Importing…</> : '📥 Import'}
            </button>
          </>
        }
      >
        <div
          className={`dropzone ${dragOver ? 'drag-over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="dropzone-icon">📄</div>
          {importFile ? (
            <>
              <div className="dropzone-text" style={{ color: 'var(--green)' }}>✅ {importFile.name}</div>
              <div className="dropzone-hint">Click to change file</div>
            </>
          ) : (
            <>
              <div className="dropzone-text">Drop your CSV file here or click to browse</div>
              <div className="dropzone-hint">Supports .csv files up to 10MB</div>
            </>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setImportFile(f); }}
          />
        </div>

        <div style={{
          background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)',
          padding: '14px 16px', border: '1px solid var(--border)',
        }}>
          <div className="text-xs font-semibold text-secondary" style={{ marginBottom: 8 }}>
            📋 CSV Format Requirements
          </div>
          <div className="text-xs text-muted" style={{ lineHeight: 1.8 }}>
            • First row must be column headers<br />
            • Must include an <strong style={{ color: 'var(--text-secondary)' }}>email</strong> column (case-insensitive)<br />
            • Optional: <strong style={{ color: 'var(--text-secondary)' }}>name</strong> column<br />
            • All other columns stored as custom fields (e.g. <code style={{ color: 'var(--accent)' }}>{"{{company}}"}</code>)<br />
            • Duplicate emails in the same list are automatically skipped
          </div>
        </div>
      </Modal>

      {/* ── Delete Confirm Modals ── */}
      <Modal
        isOpen={deleteListId !== null}
        onClose={() => setDeleteListId(null)}
        title="Delete Contact List"
        subtitle="All contacts in this list will also be deleted."
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setDeleteListId(null)}>Cancel</button>
            <button id="btn-confirm-delete-list" className="btn btn-danger" onClick={deleteList}>Delete List</button>
          </>
        }
      >
        <div className="badge badge-red" style={{ padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: '0.85rem' }}>
          ⚠️ This will permanently delete the list and all its contacts.
        </div>
      </Modal>

      <Modal
        isOpen={deleteContactId !== null}
        onClose={() => setDeleteContactId(null)}
        title="Remove Contact"
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setDeleteContactId(null)}>Cancel</button>
            <button id="btn-confirm-delete-contact" className="btn btn-danger" onClick={deleteContact}>Remove</button>
          </>
        }
      >
        <div className="text-sm text-secondary">This contact will be permanently removed from the list.</div>
      </Modal>
    </div>
  );
}
