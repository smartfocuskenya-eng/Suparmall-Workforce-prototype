import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, buildQuery, errorMessage } from '../api';
import { useAuth } from '../auth';
import type { EmailDraft, MessageThread, ThreadMessage } from '../types';
import { Icon } from '../icons';
import {
  Avatar, Banner, Button, Empty, Field, Input, Loading, Modal, PageHead, Pill, PillTabs, Select, StatusPill, Tabs, Textarea, useToast,
} from '../ui';
import { fmtDateTime, fmtRelative, shortId } from '../format';

const CHANNELS = [
  { id: 'ALL', label: 'All channels' },
  { id: 'EMAIL', label: 'Email' },
  { id: 'INTERNAL', label: 'Internal' },
  { id: 'WHATSAPP', label: 'WhatsApp' },
  { id: 'SMS', label: 'SMS' },
];

function channelIcon(ch: string): string {
  switch (ch) {
    case 'EMAIL': return 'mail';
    case 'WHATSAPP': case 'SMS': return 'phone';
    default: return 'comms';
  }
}

function channelTone(ch: string): string {
  switch (ch) {
    case 'EMAIL': return 'indigo';
    case 'WHATSAPP': return 'green';
    case 'SMS': return 'amber';
    case 'INTERNAL': return 'cyan';
    default: return 'gray';
  }
}

function channelLabel(ch: string): string {
  return CHANNELS.find((c) => c.id === ch)?.label || ch;
}

function recipientsText(list: Array<{ name?: string; email?: string; address?: string }>): string {
  if (!list || !list.length) return '—';
  return list.map((r) => r.email || r.address || r.name || 'recipient').join(', ');
}

function ProviderToggle({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="provider-toggle" role="group" aria-label="Sending mailbox">
      <button type="button" className={value === 'gmail' ? 'active' : ''} disabled={disabled} onClick={() => onChange('gmail')}>
        <Icon name="mail" size={13} /> Gmail
      </button>
      <button type="button" className={value === 'outlook' ? 'active' : ''} disabled={disabled} onClick={() => onChange('outlook')}>
        <Icon name="mail" size={13} /> Outlook
      </button>
    </div>
  );
}

export default function CommsPage() {
  const { user, can } = useAuth();
  const toast = useToast();
  const canWrite = can('comms:write');

  const [tab, setTab] = useState<'threads' | 'drafts'>('threads');
  const [channel, setChannel] = useState('ALL');
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [threadsError, setThreadsError] = useState<string | null>(null);
  const [listTick, setListTick] = useState(0);
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ thread: MessageThread; messages: ThreadMessage[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTick, setDetailTick] = useState(0);

  // Reply composer
  const [reply, setReply] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [replyProvider, setReplyProvider] = useState('gmail');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // New message modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [newChannel, setNewChannel] = useState('EMAIL');
  const [message, setMessage] = useState('');
  const [toAddress, setToAddress] = useState('');
  const [provider, setProvider] = useState('gmail');
  const [composeError, setComposeError] = useState<string | null>(null);
  const [composeBusy, setComposeBusy] = useState(false);

  // Drafts
  const [drafts, setDrafts] = useState<{ held: EmailDraft[]; sent: EmailDraft[] } | null>(null);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [draftTick, setDraftTick] = useState(0);

  const loadThreads = useCallback(async () => {
    setThreadsError(null);
    try {
      const res = await api.get<{ threads: MessageThread[] }>(`/comms/threads${buildQuery({ channel: channel === 'ALL' ? '' : channel })}`);
      const list = res.threads || [];
      setThreads(list);
      setSelectedId((prev) => (prev && list.some((t) => t.id === prev) ? prev : (list[0]?.id || null)));
    } catch (err) {
      setThreadsError(errorMessage(err));
    } finally {
      setThreadsLoading(false);
    }
  }, [channel]);

  useEffect(() => {
    if (tab === 'threads') void loadThreads();
  }, [tab, loadThreads, listTick]);

  useEffect(() => {
    if (!selectedId) { setDetail(null); return; }
    let cancelled = false;
    setDetailLoading(true);
    api.get<{ thread: MessageThread; messages: ThreadMessage[] }>(`/comms/threads/${selectedId}`)
      .then((res) => { if (!cancelled) { setDetail(res); setReplyError(null); } })
      .catch((err) => { if (!cancelled) { setDetail(null); setThreadsError(errorMessage(err)); } })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId, detailTick]);

  useEffect(() => {
    if (tab !== 'drafts') return;
    let cancelled = false;
    setDraftsLoading(true);
    setDraftsError(null);
    api.get<{ held: EmailDraft[]; sent: EmailDraft[] }>('/comms/drafts')
      .then((res) => { if (!cancelled) setDrafts({ held: res.held || [], sent: res.sent || [] }); })
      .catch((err) => { if (!cancelled) setDraftsError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setDraftsLoading(false); });
    return () => { cancelled = true; };
  }, [tab, draftTick]);

  // Reset composer when switching threads
  useEffect(() => { setReply(''); setReplyTo(''); setReplyError(null); }, [selectedId]);

  const visibleThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) => `${t.subject} ${t.createdByName || ''} ${t.departmentName || ''} ${t.lastMessage?.preview || ''}`.toLowerCase().includes(q));
  }, [threads, search]);

  const openCompose = () => {
    setSubject(''); setNewChannel('EMAIL'); setMessage(''); setToAddress(''); setProvider('gmail'); setComposeError(null);
    setComposeOpen(true);
  };

  const submitCompose = async () => {
    setComposeError(null);
    if (!subject.trim()) { setComposeError('Add a subject so the recipient and your team can identify the conversation.'); return; }
    if (!message.trim()) { setComposeError('Write the message you want to send.'); return; }
    if (newChannel !== 'INTERNAL' && !toAddress.trim()) { setComposeError(`Add the recipient’s ${newChannel === 'EMAIL' ? 'email address' : 'phone number'} for this ${channelLabel(newChannel).toLowerCase()} message.`); return; }
    setComposeBusy(true);
    try {
      const res = await api.post<{ thread: MessageThread }>('/comms/threads', {
        subject: subject.trim(),
        channel: newChannel,
        message: message.trim(),
        toAddress: newChannel === 'INTERNAL' ? undefined : toAddress.trim() || undefined,
        provider: newChannel === 'EMAIL' ? provider : undefined,
      });
      setComposeOpen(false);
      setTab('threads');
      setChannel('ALL');
      setSelectedId(res.thread.id);
      setListTick((t) => t + 1);
      setDraftTick((t) => t + 1);
      toast.push('success', newChannel === 'EMAIL'
        ? `Email recorded as sent via ${provider === 'outlook' ? 'Outlook' : 'Gmail'} (simulated dispatch — nothing left the server).`
        : `${channelLabel(newChannel)} message recorded in a new conversation (simulated dispatch).`);
    } catch (err) {
      setComposeError(errorMessage(err));
    } finally {
      setComposeBusy(false);
    }
  };

  const thread = detail?.thread || threads.find((t) => t.id === selectedId) || null;
  const isEmail = thread?.channel === 'EMAIL';
  const closed = thread?.status === 'CLOSED';

  useEffect(() => { setReplyProvider(isEmail ? 'gmail' : 'gmail'); }, [thread?.id, isEmail]);

  const sendReply = async () => {
    if (!thread || replyBusy) return;
    setReplyError(null);
    if (!reply.trim()) { setReplyError('Write a reply before sending.'); return; }
    if (isEmail && !replyTo.trim()) { setReplyError('Add the recipient email address for this reply.'); return; }
    setReplyBusy(true);
    try {
      const res = await api.post<{ message: ThreadMessage }>(`/comms/threads/${thread.id}/messages`, {
        body: reply.trim(),
        toAddress: replyTo.trim() || undefined,
        provider: thread.channel === 'EMAIL' ? replyProvider : undefined,
      });
      setReply(''); 
      setDetailTick((t) => t + 1);
      setListTick((t) => t + 1);
      toast.push('success', `Reply recorded as sent via ${res.message.provider || 'simulated channel'} (${shortId(res.message.providerMessageId)}).`);
    } catch (err) {
      setReplyError(errorMessage(err));
    } finally {
      setReplyBusy(false);
    }
  };

  const threadCount = threads.length;
  const draftCount = drafts ? drafts.held.length + drafts.sent.length : undefined;

  return (
    <div>
      <PageHead
        title="Communication"
        sub="Email, WhatsApp, SMS and internal conversations in one shared record. Every outbound message is logged with a simulated provider message ID, so the thread history and audit trail match what the agent gate approved."
        actions={
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'threads', label: 'Threads', count: threadCount, icon: 'comms' },
                { id: 'drafts', label: 'Agent drafts', count: draftCount, icon: 'agent' },
              ]}
            />
            <Button variant="primary" icon="plus" disabled={!canWrite} title={canWrite ? undefined : 'Your role does not include comms:write'} onClick={openCompose}>New message</Button>
          </>
        }
      />

      <div className="mb-16">
        <Banner tone="terra">
          <b>Simulated delivery.</b> Nothing is actually sent to customers or colleagues from this pilot: email (Gmail / Outlook), SMS and WhatsApp dispatches are recorded with <span className="mono">mock-…</span> provider IDs, and provider switching changes which mailbox account is recorded on the message.
        </Banner>
      </div>

      {tab === 'threads' && (
        <>
          {threadsError && <div className="mb-12"><Banner tone="error">{threadsError}</Banner></div>}
          <div className="filter-bar">
            <PillTabs value={channel} onChange={setChannel} tabs={CHANNELS.map((c) => ({ id: c.id, label: c.label }))} />
            <span className="grow" />
            <div className="input-icon" style={{ width: 260 }}>
              <Icon name="search" size={15} />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search threads…" aria-label="Search threads" />
            </div>
          </div>

          {threadsLoading && threads.length === 0 ? (
            <div className="card"><Loading label="Loading conversations…" /></div>
          ) : threads.length === 0 ? (
            <div className="card">
              <Empty
                icon="comms"
                title="No conversations yet"
                text="Start a new email, WhatsApp, SMS or internal conversation. You will see threads for your department and anything you created."
                action={canWrite ? <Button variant="primary" icon="plus" onClick={openCompose}>New message</Button> : undefined}
              />
            </div>
          ) : (
            <div className="comms-layout">
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="card-head" style={{ paddingBottom: 12 }}>
                  <div>
                    <div className="card-title">Conversations</div>
                    <div className="card-sub">{visibleThreads.length} of {threads.length} thread(s) · {channel === 'ALL' ? 'all channels' : channelLabel(channel)}</div>
                  </div>
                </div>
                <div className="thread-list">
                  {visibleThreads.length === 0 && <div className="small muted" style={{ padding: '18px 16px' }}>No threads match “{search}”.</div>}
                  {visibleThreads.map((t) => (
                    <button key={t.id} className={`thread-item${selectedId === t.id ? ' active' : ''}`} onClick={() => setSelectedId(t.id)}>
                      <div className="ti-top">
                        <span className="ti-subject">{t.subject}</span>
                        <Pill tone={channelTone(t.channel)}>{channelLabel(t.channel)}</Pill>
                      </div>
                      <div className="ti-preview">{t.lastMessage ? `${t.lastMessage.direction === 'OUTBOUND' ? 'You: ' : 'Them: '}${t.lastMessage.preview}` : 'No messages yet'}</div>
                      <div className="ti-meta">
                        <StatusPill status={t.status} />
                        <span>{t.messageCount} message{t.messageCount === 1 ? '' : 's'}</span>
                        {t.departmentName && <span>· {t.departmentName}</span>}
                        {t.lastMessage && <span>· {fmtRelative(t.lastMessage.createdAt)}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="card" style={{ overflow: 'hidden' }}>
                {!thread ? (
                  <Empty icon="mail" title="Select a conversation" text="Choose a thread on the left to read its full history and reply." />
                ) : (
                  <>
                    <div className="card-head" style={{ paddingBottom: 14, alignItems: 'flex-start' }}>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <span className="card-title" style={{ fontSize: 16 }}>{thread.subject}</span>
                          <Pill tone={channelTone(thread.channel)} dot>{channelLabel(thread.channel)}</Pill>
                          <StatusPill status={thread.status} />
                        </div>
                        <div className="card-sub">
                          {thread.departmentName || 'No department'} · started by {thread.createdByName || 'system'}
                          {thread.createdAt ? ` · ${fmtDateTime(thread.createdAt)}` : ''}
                        </div>
                      </div>
                      <div className="row" style={{ gap: 6, flex: 'none' }}>
                        <Pill tone="gray" outline><Icon name="comms" size={12} /> {thread.messageCount}</Pill>
                      </div>
                    </div>

                    {detailLoading && !detail ? (
                      <Loading label="Loading messages…" />
                    ) : (
                      <div className="chat">
                        {(detail?.messages || []).length === 0 && <div className="small muted center" style={{ padding: 20 }}>No messages recorded on this thread.</div>}
                        {(detail?.messages || []).map((m) => {
                          const out = m.direction === 'OUTBOUND';
                          return (
                            <div key={m.id} className={`bubble ${out ? 'out' : 'in'}`}>
                              <div className="b-meta">
                                <span>{out ? (m.sentByName || m.fromAddress || 'Sent') : (m.fromAddress || m.toAddress || 'Received')}</span>
                                {out && m.toAddress && <span>→ {m.toAddress}</span>}
                                <span>· {fmtDateTime(m.createdAt)}</span>
                                {out && m.provider && (
                                  <Pill tone={m.provider === 'outlook' ? 'cyan' : m.provider === 'gmail' ? 'indigo' : 'gray'} outline title={m.providerMessageId || undefined}>
                                    {m.provider}{m.providerMessageId ? ` · ${m.providerMessageId.startsWith('mock-') ? 'simulated' : ''}` : ''}
                                  </Pill>
                                )}
                              </div>
                              <div className="b-body">{m.body}</div>
                              {out && m.providerMessageId && (
                                <div className="xs muted mono mt-4" style={{ wordBreak: 'break-all' }}>{m.providerMessageId}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {closed ? (
                      <div className="composer">
                        <Banner tone="info">This thread is closed and can no longer receive replies. Start a new message if the conversation needs to continue.</Banner>
                      </div>
                    ) : !canWrite ? (
                      <div className="composer">
                        <Banner tone="info">Your role does not include the <span className="mono">comms:write</span> permission, so this conversation is read-only.</Banner>
                      </div>
                    ) : (
                      <div className="composer">
                        {replyError && <Banner tone="error">{replyError}</Banner>}
                        <Textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={isEmail ? 'Write your reply. It will be recorded as sent from the Operations mailbox…' : 'Write your reply…'} aria-label="Reply message" />
                        <div className="row-wrap" style={{ gap: 8 }}>
                          {thread.channel !== 'INTERNAL' && (
                            <div className="input-icon" style={{ flex: '1 1 220px', minWidth: 180 }}>
                              <Icon name={isEmail ? 'mail' : 'phone'} size={15} />
                              <Input value={replyTo} onChange={(e) => setReplyTo(e.target.value)} placeholder={isEmail ? 'customer@example.com' : 'Recipient phone number'} aria-label="Reply recipient" />
                            </div>
                          )}
                          {isEmail && <ProviderToggle value={replyProvider} onChange={setReplyProvider} />}
                          <Button variant="primary" icon="send" loading={replyBusy} onClick={() => void sendReply()}>Send reply</Button>
                        </div>
                        <div className="xs muted">Simulated dispatch · recorded against {isEmail ? (replyProvider === 'outlook' ? 'the Outlook account' : 'the Gmail account') : `${channelLabel(thread.channel).toLowerCase()} channel`} and written to the audit trail.</div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'drafts' && (
        <div className="stack">
          {draftsError && <Banner tone="error">{draftsError}</Banner>}
          {draftsLoading && !drafts ? (
            <div className="card"><Loading label="Loading agent email drafts…" /></div>
          ) : !drafts ? (
            <div className="card"><Empty icon="agent" title="Drafts unavailable" text={draftsError || 'Try refreshing the drafts list.'} action={<Button variant="outline" size="sm" onClick={() => setDraftTick((t) => t + 1)}>Retry</Button>} /></div>
          ) : (
            <>
              <div className="card">
                <div className="card-head">
                  <div>
                    <div className="card-title">Held at the email gate</div>
                    <div className="card-sub">Drafts parked by the AI Operations Agent or the CEO. They are <b>not sent</b> and can only be released from the agent run that produced them.</div>
                  </div>
                  <Pill tone={drafts.held.length ? 'amber' : 'gray'} dot>{drafts.held.length} held</Pill>
                </div>
                <div className="card-body col gap-12">
                  {drafts.held.length === 0 ? (
                    <div className="small muted">No drafts are on hold. When a gated outbound email is held instead of approved, it appears here.</div>
                  ) : drafts.held.map((d) => (
                    <div className="draft-card" key={d.id}>
                      <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ minWidth: 0 }}>
                          <div className="strong small">{d.subject}</div>
                          <div className="xs muted mt-4">To: {recipientsText(d.toAddresses)} · {d.fromAddress || 'operations@suparmall.co.ke'}</div>
                        </div>
                        <div className="row-wrap" style={{ gap: 6 }}>
                          <Pill tone="amber" dot>Held · not sent</Pill>
                          <Pill tone={d.provider === 'outlook' ? 'cyan' : 'indigo'} outline>{d.provider}</Pill>
                        </div>
                      </div>
                      <div className="dc-body">{d.editedBody || d.body}</div>
                      <div className="xs muted">Created {fmtDateTime(d.createdAt)} · Draft {shortId(d.id)} {d.deciderName ? `· held by ${d.deciderName}` : ''}</div>
                    </div>
                  ))}
                  {drafts.held.length > 0 && (
                    <Banner tone="info">Held drafts cannot be sent from this page. Open <b>AI Ops Agent</b> in the sidebar to find the run and approve, edit-then-send or keep holding.</Banner>
                  )}
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <div>
                    <div className="card-title">Released by the agent gate</div>
                    <div className="card-sub">Outbound emails approved or edited by the CEO before dispatch. Each shows the provider and simulated message ID recorded on the thread.</div>
                  </div>
                  <Pill tone={drafts.sent.length ? 'green' : 'gray'} dot>{drafts.sent.length} sent</Pill>
                </div>
                <div className="card-body col gap-12">
                  {drafts.sent.length === 0 ? (
                    <div className="small muted">Nothing has been released from the agent’s email gate yet. Run the agent from <b>AI Ops Agent</b>, then approve or edit a draft to send it.</div>
                  ) : drafts.sent.map((d) => {
                    const edited = !!d.editedBody && d.editedBody !== d.body;
                    return (
                      <div className="draft-card" key={d.id}>
                        <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                          <div style={{ minWidth: 0 }}>
                            <div className="strong small">{d.subject}</div>
                            <div className="xs muted mt-4">To: {recipientsText(d.toAddresses)} · {d.fromAddress || 'operations@suparmall.co.ke'}</div>
                          </div>
                          <div className="row-wrap" style={{ gap: 6 }}>
                            <Pill tone="green" dot>Sent</Pill>
                            {edited && <Pill tone="terra" outline>Edited before send</Pill>}
                            <Pill tone={d.provider === 'outlook' ? 'cyan' : 'indigo'} outline>{d.provider}</Pill>
                          </div>
                        </div>
                        <div className="dc-body">{d.editedBody || d.body}</div>
                        <div className="xs muted">
                          {d.deciderName ? `${edited ? 'Edited and sent' : 'Approved and sent'} by ${d.deciderName}` : 'Sent'} · {fmtDateTime(d.decidedAt || d.createdAt)}
                          {d.providerMessageId ? <> · <span className="mono" style={{ wordBreak: 'break-all' }}>{d.providerMessageId}</span></> : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ---------- New message modal ---------- */}
      <Modal
        open={composeOpen}
        onClose={() => { if (!composeBusy) setComposeOpen(false); }}
        title="New message"
        sub="Starts a new conversation thread. Sending is simulated and recorded in the audit trail."
        size="lg"
        footer={
          <>
            <Button variant="ghost" disabled={composeBusy} onClick={() => setComposeOpen(false)}>Cancel</Button>
            <Button variant="primary" icon="send" loading={composeBusy} onClick={() => void submitCompose()}>Send message</Button>
          </>
        }
      >
        <div className="col gap-12">
          {composeError && <Banner tone="error">{composeError}</Banner>}
          <div className="form-grid">
            <Field label="Channel" required>
              <Select value={newChannel} onChange={(e) => setNewChannel(e.target.value)}>
                <option value="EMAIL">Email</option>
                <option value="INTERNAL">Internal note / message</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="SMS">SMS</option>
              </Select>
            </Field>
            <Field
              label={newChannel === 'EMAIL' ? 'To (email address)' : newChannel === 'INTERNAL' ? 'Audience' : newChannel === 'WHATSAPP' ? 'To (WhatsApp number)' : 'To (phone number)'}
              required={newChannel !== 'INTERNAL'}
              hint={newChannel === 'INTERNAL' ? 'Internal messages stay inside the Workforce OS.' : 'Recorded as the recipient on the thread; nothing is actually transmitted.'}
            >
              <Input
                value={toAddress} onChange={(e) => setToAddress(e.target.value)}
                disabled={newChannel === 'INTERNAL'}
                placeholder={newChannel === 'INTERNAL' ? 'Your department' : newChannel === 'EMAIL' ? 'customer@example.com' : '+254 7XX XXX XXX'}
              />
            </Field>
          </div>
          <Field label="Subject" required>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Follow-up on your service booking" />
          </Field>
          {newChannel === 'EMAIL' && (
            <div className="row-wrap" style={{ gap: 10 }}>
              <span className="small strong">Send from</span>
              <ProviderToggle value={provider} onChange={setProvider} />
              <span className="xs muted">The selected mailbox is recorded as the sender (simulated).</span>
            </div>
          )}
          <Field label="Message" required>
            <Textarea rows={6} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Write your message…" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
