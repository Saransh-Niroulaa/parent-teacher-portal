import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../api';
import { Message, Student, User } from '../types';
import { SendIcon } from './Icons';

interface MessagesTabProps {
  user: User;
  activeStudent: Student | null;
  onReadChange: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const MessagesTab: React.FC<MessagesTabProps> = ({ user, activeStudent, onReadChange, onNotify }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [contacts, setContacts] = useState<User[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<number | null>(null);
  const [contactFilter, setContactFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = async (peerId?: number | null) => {
    const query = peerId ? `?peerId=${peerId}` : '';
    const res = await apiRequest<{ messages: Message[]; contacts: User[] }>(`/api/messages${query}`);
    setMessages(res.messages);
    setContacts(res.contacts);
    if (res.contacts.length > 0) {
      const validSelection = selectedPeerId && res.contacts.some((c) => c.id === selectedPeerId);
      if (!validSelection) {
        const defaultContact =
          activeStudent?.homeroom_teacher_id &&
          res.contacts.find((c) => c.id === activeStudent.homeroom_teacher_id);
        setSelectedPeerId(defaultContact ? defaultContact.id : res.contacts[0].id);
      }
    } else {
      setSelectedPeerId(null);
    }
    if (peerId) {
      onReadChange();
    }
  };

  useEffect(() => {
    setLoading(messages.length === 0 && contacts.length === 0);
    loadMessages(selectedPeerId)
      .catch((err) => {
        onNotify(err instanceof Error ? err.message : 'Unable to load messages', true);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeerId, user.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedPeerId]);

  const activeThread = useMemo(() => {
    if (!selectedPeerId) return [];
    return messages.filter(
      (m) =>
        (m.sender_id === user.id && m.receiver_id === selectedPeerId) ||
        (m.sender_id === selectedPeerId && m.receiver_id === user.id)
    );
  }, [messages, selectedPeerId, user.id]);

  const unreadByContact = useMemo(() => {
    const counts = new Map<number, number>();
    for (const m of messages) {
      if (m.receiver_id === user.id && !m.read_at) {
        counts.set(m.sender_id, (counts.get(m.sender_id) || 0) + 1);
      }
    }
    return counts;
  }, [messages, user.id]);

  const selectedContact = contacts.find((c) => c.id === selectedPeerId) || null;
  const visibleContacts = useMemo(() => {
    const q = contactFilter.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.subject_specialty || '').toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q)
    );
  }, [contacts, contactFilter]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeerId || !draft.trim()) return;
    setSending(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          receiver_id: selectedPeerId,
          student_id: activeStudent?.id ?? null,
          body: draft.trim(),
        }),
      });
      setDraft('');
      await loadMessages(selectedPeerId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send message', true);
    } finally {
      setSending(false);
    }
  };

  const initials = (name: string) =>
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0])
      .join('')
      .toUpperCase();

  return (
    <div className="surface messages-layout">
      <aside className="contacts-pane" aria-label="Contacts">
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'grid', gap: 8 }}>
          <strong style={{ fontSize: '0.9rem' }}>Contacts</strong>
          <input
            aria-label="Filter contacts"
            className="input"
            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
            placeholder="Search contacts"
            value={contactFilter}
            onChange={(e) => setContactFilter(e.target.value)}
          />
        </div>
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loading && contacts.length === 0 ? (
            <div style={{ padding: 14 }} className="stack">
              <div className="skeleton" style={{ height: 42, width: '100%' }} />
              <div className="skeleton" style={{ height: 42, width: '100%' }} />
            </div>
          ) : (
            visibleContacts.map((c) => {
              const unread = unreadByContact.get(c.id) || 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`contact-row ${c.id === selectedPeerId ? 'active' : ''}`}
                  onClick={() => setSelectedPeerId(c.id)}
                >
                  <div className="avatar-circle">{initials(c.name)}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {c.name}
                      </strong>
                      {unread > 0 && <span className="nav-badge num">{unread}</span>}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {c.subject_specialty || c.role}
                    </div>
                  </div>
                </button>
              );
            })
          )}
          {!loading && visibleContacts.length === 0 && (
            <div style={{ padding: 16, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              No contacts match your search.
            </div>
          )}
        </div>
      </aside>

      <section className="thread-pane" aria-label="Conversation">
        <div className="surface-header">
          {selectedContact ? (
            <div>
              <h2 style={{ fontSize: '1.05rem' }}>{selectedContact.name}</h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {selectedContact.subject_specialty || selectedContact.role} · {selectedContact.email}
              </div>
            </div>
          ) : (
            <h2 style={{ fontSize: '1.05rem' }}>Select a contact</h2>
          )}
          {activeStudent && (
            <span className="tag tag-neutral">
              Student: {activeStudent.name} ({activeStudent.class_name})
            </span>
          )}
        </div>

        <div className="thread-scroll">
          {loading && activeThread.length === 0 ? (
            <div className="stack">
              <div className="skeleton" style={{ height: 56, width: '70%' }} />
              <div className="skeleton" style={{ height: 56, width: '65%', alignSelf: 'flex-end' }} />
            </div>
          ) : (
            activeThread.map((m) => {
              const mine = m.sender_id === user.id;
              return (
                <div key={m.id} className={`bubble ${mine ? 'mine' : ''}`}>
                  {m.student_name && (
                    <div style={{ fontSize: '0.74rem', fontWeight: 600, opacity: 0.8, marginBottom: 4 }}>
                      Regarding: {m.student_name}
                    </div>
                  )}
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                  <div className="bubble-meta">
                    <span>{mine ? 'You' : m.sender_name}</span>
                    <span className="num">{m.created_at.slice(0, 16)}</span>
                  </div>
                </div>
              );
            })
          )}
          {!loading && activeThread.length === 0 && (
            <div style={{ margin: 'auto', color: 'var(--text-muted)', padding: 24 }}>
              No messages in this conversation yet. Write below to start.
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="composer-bar">
          <input
            aria-label="Message text"
            className="input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={selectedContact ? `Write a message to ${selectedContact.name}` : 'Select a contact'}
            disabled={!selectedContact || sending}
          />
          <button type="submit" className="btn btn-primary" disabled={!selectedContact || sending || !draft.trim()}>
            <SendIcon /> Send
          </button>
        </form>
      </section>
    </div>
  );
};
