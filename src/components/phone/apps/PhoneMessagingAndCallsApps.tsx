import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BellOff,
  CalendarPlus,
  Check,
  MessageSquare,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Search,
  Send,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { PlayerCareerSave } from '../../../game/playerCareer';
import {
  initiateOutgoingPhoneCall,
  markPhoneThreadRead,
  normalizePhoneState,
  openOrStartContactThread,
  respondToIncomingCall,
  respondToPhoneInvitation,
  sendPhoneMessage,
  toggleContactPrivacyState,
} from '../../../game/playerCareerPhoneEngine';
import type {
  PhoneAppId,
  PhoneCallMode,
  PhoneContactCategory,
} from '../../../game/playerCareerPhoneTypes';

// ============================================================================
// 1. MESSAGES APP (INDIVIDUAL + GROUP CHATS + INVITATIONS)
// ============================================================================

interface PhoneMessagesAppProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  initialThreadId?: string | null;
}

export const PhoneMessagesApp: React.FC<PhoneMessagesAppProps> = ({
  save,
  onUpdateSave,
  initialThreadId,
}) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    initialThreadId ?? null
  );
  const [draftText, setDraftText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedThread = phone.threads.find((t) => t.id === selectedThreadId) ?? null;
  const threadContact = selectedThread?.primaryContactId
    ? phone.contacts.find((c) => c.id === selectedThread.primaryContactId)
    : undefined;
  const linkedInvitations = selectedThread
    ? phone.invitations.filter(
        (i) => i.linkedThreadId === selectedThread.id && i.status === 'pending'
      )
    : [];

  const handleOpenThread = (threadId: string) => {
    setSelectedThreadId(threadId);
    onUpdateSave(markPhoneThreadRead(save, threadId));
  };

  const handleSendText = (txt: string) => {
    if (!selectedThread || !txt.trim()) return;
    const res = sendPhoneMessage(save, selectedThread.id, txt);
    if (res.sent) {
      onUpdateSave(res.save);
      setDraftText('');
    }
  };

  const handleInviteDecision = (
    invitationId: string,
    action: 'accept' | 'decline' | 'reschedule'
  ) => {
    const res = respondToPhoneInvitation(save, invitationId, action);
    onUpdateSave(res.save);
    setFeedback(res.message);
  };

  if (selectedThread) {
    return (
      <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-messages-thread">
        {/* Thread Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0f1a2e] px-2.5 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="msg-back-to-inbox-btn"
              onClick={() => setSelectedThreadId(null)}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                {selectedThread.title}
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                {selectedThread.subtitle}
              </div>
            </div>
          </div>

          {threadContact && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="Mute notifications"
                onClick={() =>
                  onUpdateSave(toggleContactPrivacyState(save, threadContact.id, 'mute'))
                }
                className={`rounded-md p-1.5 text-[10px] ${
                  threadContact.muted
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'bg-white/8 text-slate-300'
                }`}
              >
                <BellOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title={threadContact.blocked ? 'Unblock contact' : 'Block contact'}
                onClick={() =>
                  onUpdateSave(toggleContactPrivacyState(save, threadContact.id, 'block'))
                }
                className={`rounded-md p-1.5 text-[10px] ${
                  threadContact.blocked
                    ? 'bg-rose-500/30 text-rose-300'
                    : 'bg-white/8 text-slate-300'
                }`}
              >
                <Ban className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {feedback && (
          <div className="mx-2 mt-1.5 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 flex justify-between gap-2">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)}>✕</button>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-2">
          {selectedThread.messages.length === 0 ? (
            <div className="text-center text-xs text-slate-400 py-6">
              Start a conversation with {selectedThread.title}.
            </div>
          ) : (
            selectedThread.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.isFromUser ? 'items-end' : 'items-start'}`}
              >
                {!m.isFromUser && (
                  <span className="text-[9px] font-bold text-slate-400 ml-1 mb-0.5">
                    {m.senderName}
                  </span>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-snug ${
                    m.isFromUser
                      ? 'bg-sky-600 text-white rounded-br-sm'
                      : 'bg-[#17233b] text-slate-100 border border-white/10 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                <span className="text-[9px] text-slate-500 mt-0.5 mx-1">
                  {m.dateLabel} · {m.timeLabel}
                </span>
              </div>
            ))
          )}

          {/* Embedded Invitation Cards inside thread */}
          {linkedInvitations.map((inv) => (
            <div
              key={inv.id}
              data-testid={`msg-invite-card-${inv.id}`}
              className="rounded-xl border border-amber-400/35 bg-amber-950/35 p-2.5 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-amber-300">
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Invitation · {inv.dateLabel} ({inv.timeSlot})</span>
              </div>
              <div className="text-xs font-extrabold text-white">{inv.title}</div>
              <p className="text-[11px] text-slate-300">{inv.description}</p>
              {inv.conflictWarning && (
                <div className="text-[10px] font-bold text-rose-300">{inv.conflictWarning}</div>
              )}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  data-testid={`invite-accept-${inv.id}`}
                  onClick={() => handleInviteDecision(inv.id, 'accept')}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => handleInviteDecision(inv.id, 'reschedule')}
                  className="rounded-lg bg-sky-600/80 px-2.5 py-1 text-[10px] font-bold text-white"
                >
                  Reschedule
                </button>
                <button
                  type="button"
                  onClick={() => handleInviteDecision(inv.id, 'decline')}
                  className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-[10px] font-bold text-slate-200"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Suggested Replies + Custom Input */}
        {selectedThread.blocked ? (
          <div className="border-t border-white/10 bg-[#0f1a2e] p-2.5 text-center text-[11px] text-rose-300">
            Contact blocked. Unblock above to resume messaging.
          </div>
        ) : (
          <div className="border-t border-white/10 bg-[#0f1a2e] p-2 space-y-1.5">
            {selectedThread.suggestedReplies.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {selectedThread.suggestedReplies.slice(0, 2).map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    data-testid={`msg-suggested-reply-${rep.id}`}
                    onClick={() => handleSendText(rep.text)}
                    className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25 truncate max-w-full"
                  >
                    {rep.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="text"
                enterKeyHint="send"
                autoComplete="off"
                data-testid="msg-custom-input"
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendText(draftText);
                }}
                placeholder="Type message..."
                className="flex-1 rounded-xl border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="button"
                data-testid="msg-send-btn"
                onClick={() => handleSendText(draftText)}
                className="rounded-xl bg-sky-500 p-2 text-white hover:bg-sky-400"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-messages">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
          Messages
        </span>
        <span className="text-[10px] font-bold text-slate-400">
          {phone.threads.length} chats
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-white/8">
        {phone.threads.map((thr) => {
          const lastMsg = thr.messages[thr.messages.length - 1];
          const isGroup = thr.kind !== 'dm';
          return (
            <button
              key={thr.id}
              type="button"
              data-testid={`msg-thread-row-${thr.id}`}
              onClick={() => handleOpenThread(thr.id)}
              className="w-full px-3 py-2.5 text-left hover:bg-white/5 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-xs font-extrabold text-white ${
                    isGroup
                      ? 'bg-gradient-to-br from-emerald-500 to-teal-700'
                      : 'bg-gradient-to-br from-sky-500 to-blue-700'
                  }`}
                >
                  {isGroup ? <Users className="h-4 w-4" /> : thr.title.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-white truncate">
                      {thr.title}
                    </span>
                    {thr.muted && <BellOff className="h-3 w-3 text-slate-500 shrink-0" />}
                    {thr.blocked && <Ban className="h-3 w-3 text-rose-400 shrink-0" />}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {lastMsg
                      ? `${lastMsg.isFromUser ? 'You: ' : ''}${lastMsg.text}`
                      : thr.subtitle}
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-[9px] text-slate-500">{thr.lastActivityLabel}</span>
                {thr.unreadCount > 0 && (
                  <span className="rounded-full bg-sky-500 px-1.5 py-0.2 text-[9px] font-black text-white">
                    {thr.unreadCount}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 2. CALLS APP (VOICE & VIDEO CALLS + INCOMING CALL + CALL HISTORY)
// ============================================================================

interface PhoneCallsAppProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
}

export const PhoneCallsApp: React.FC<PhoneCallsAppProps> = ({ save, onUpdateSave }) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [selectedCallTranscriptId, setSelectedCallTranscriptId] = useState<string | null>(null);
  const incomingCall = phone.activeIncomingCallId
    ? phone.calls.find((c) => c.id === phone.activeIncomingCallId && c.status === 'ringing')
    : undefined;
  const activeTranscript = selectedCallTranscriptId
    ? phone.calls.find((c) => c.id === selectedCallTranscriptId)
    : undefined;

  const handleDial = (contactId: string, mode: PhoneCallMode) => {
    const res = initiateOutgoingPhoneCall(save, contactId, mode);
    onUpdateSave(res.save);
    if (res.call) setSelectedCallTranscriptId(res.call.id);
  };

  if (incomingCall) {
    return (
      <div
        data-testid="phone-incoming-call-screen"
        className="flex flex-col justify-between h-full bg-gradient-to-b from-[#0f2547] via-[#091428] to-[#050811] text-white p-4"
      >
        <div className="text-center pt-4 space-y-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 animate-pulse">
            {incomingCall.mode === 'video' ? (
              <Video className="h-3 w-3" />
            ) : (
              <PhoneIncoming className="h-3 w-3" />
            )}
            Incoming {incomingCall.mode === 'video' ? 'Video' : 'Voice'} Call
          </span>
          <div className="mx-auto h-16 w-16 rounded-full bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-xl font-black shadow-lg ring-4 ring-sky-400/30">
            {incomingCall.contactName.slice(0, 2).toUpperCase()}
          </div>
          <div className="font-display text-lg font-extrabold">{incomingCall.contactName}</div>
          <div className="text-xs text-slate-300">{incomingCall.contactRole}</div>
          <div className="text-[11px] font-semibold text-amber-300">{incomingCall.topicTitle}</div>
        </div>

        <div className="space-y-2 pb-2">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="call-accept-btn"
              onClick={() => {
                onUpdateSave(respondToIncomingCall(save, incomingCall.id, 'accept'));
                setSelectedCallTranscriptId(incomingCall.id);
              }}
              className="rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              <Phone className="h-4 w-4" /> Accept
            </button>
            <button
              type="button"
              data-testid="call-decline-btn"
              onClick={() => onUpdateSave(respondToIncomingCall(save, incomingCall.id, 'decline'))}
              className="rounded-xl bg-rose-600 py-2.5 text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              <PhoneOff className="h-4 w-4" /> Decline
            </button>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSave(respondToIncomingCall(save, incomingCall.id, 'ignore'))}
            className="w-full rounded-xl border border-white/15 bg-white/8 py-2 text-[11px] font-bold text-slate-300"
          >
            Ignore (Send to Missed Calls)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-calls">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] flex items-center justify-between">
        <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
          Calls &amp; Video
        </span>
        <span className="text-[10px] text-slate-400">{phone.calls.length} logged</span>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {activeTranscript && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/35 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-emerald-300">
              <span>
                {activeTranscript.mode === 'video' ? 'Video Call' : 'Voice Call'} ·{' '}
                {activeTranscript.contactName}
              </span>
              <button type="button" onClick={() => setSelectedCallTranscriptId(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {activeTranscript.dialogueLines.map((line, i) => (
              <p key={i} className="text-xs text-slate-200 leading-snug">
                {line}
              </p>
            ))}
            <div className="text-[10px] text-slate-400">
              Duration: {activeTranscript.durationSec}s · {activeTranscript.dateLabel}
            </div>
          </div>
        )}

        {/* Quick Dial Contacts */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300 mb-1.5">
            Quick Call &amp; Video Dial
          </div>
          <div className="space-y-1.5">
            {phone.contacts
              .filter((c) => !c.blocked)
              .slice(0, 6)
              .map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#10192d] px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{c.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{c.roleLabel}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      data-testid={`call-voice-${c.id}`}
                      onClick={() => handleDial(c.id, 'voice')}
                      className="rounded-lg bg-emerald-600/85 p-1.5 text-white hover:bg-emerald-500"
                      title="Voice Call"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      data-testid={`call-video-${c.id}`}
                      onClick={() => handleDial(c.id, 'video')}
                      className="rounded-lg bg-sky-600/85 p-1.5 text-white hover:bg-sky-500"
                      title="Video Call"
                    >
                      <Video className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Call History */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Recent History
          </div>
          {phone.calls.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#10192d] p-3 text-center text-xs text-slate-400">
              No recent calls yet. Tap a contact above to start a voice or video call.
            </div>
          ) : (
            <div className="space-y-1.5">
              {phone.calls.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCallTranscriptId(c.id)}
                  className="w-full text-left rounded-xl border border-white/10 bg-[#10192d] px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {c.status === 'missed' ? (
                      <PhoneMissed className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    ) : c.mode === 'video' ? (
                      <Video className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Phone className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{c.contactName}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {c.status} · {c.topicTitle}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-500 shrink-0">{c.timeLabel}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. CONTACTS APP
// ============================================================================

interface PhoneContactsAppProps {
  save: PlayerCareerSave;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  onOpenApp: (app: PhoneAppId, targetId?: string) => void;
}

const CONTACT_FILTER_TABS: ReadonlyArray<{ id: 'all' | PhoneContactCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'teammate', label: 'Squad' },
  { id: 'manager', label: 'Manager' },
  { id: 'agent', label: 'Agent' },
  { id: 'family', label: 'Family' },
  { id: 'friend', label: 'Friends' },
];

export const PhoneContactsApp: React.FC<PhoneContactsAppProps> = ({
  save,
  onUpdateSave,
  onOpenApp,
}) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | PhoneContactCategory>('all');

  const filtered = phone.contacts.filter((c) => {
    const matchesCat = filterCat === 'all' || c.category === filterCat;
    const q = query.trim().toLowerCase();
    const matchesQ =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.roleLabel.toLowerCase().includes(q) ||
      c.personality.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  return (
    <div className="flex flex-col h-full bg-[#09111f] text-slate-100" data-testid="phone-app-contacts">
      <div className="px-3 py-2 border-b border-white/10 bg-[#0f1a2e] space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
            Contacts
          </span>
          <span className="text-[10px] text-slate-400">{phone.contacts.length} total</span>
        </div>
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            inputMode="text"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, role, trait..."
            className="w-full rounded-lg border border-white/15 bg-black/30 pl-8 pr-2.5 py-1 text-xs text-white placeholder:text-slate-500"
          />
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {CONTACT_FILTER_TABS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterCat(f.id)}
              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                filterCat === f.id
                  ? 'bg-sky-500 text-white'
                  : 'bg-white/8 text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filtered.map((c) => (
          <div
            key={c.id}
            data-testid={`contact-card-${c.id}`}
            className="rounded-xl border border-white/10 bg-[#10192d] p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="h-8 w-8 rounded-full flex items-center justify-center text-[11px] font-black text-white shrink-0"
                  style={{ backgroundColor: c.avatarBg }}
                >
                  {c.avatarInitials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white truncate">
                    {c.name}{' '}
                    {c.verified && <span className="text-sky-400 text-[10px]">✓</span>}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {c.roleLabel} · {c.personality}
                  </div>
                </div>
              </div>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                Rel {c.relationshipScore}
              </span>
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const res = openOrStartContactThread(save, c.id);
                    onUpdateSave(res.save);
                    onOpenApp('messages', res.threadId);
                  }}
                  className="rounded-lg bg-sky-600/85 px-2 py-1 text-[10px] font-bold text-white flex items-center gap-1"
                >
                  <MessageSquare className="h-3 w-3" /> Message
                </button>
                <button
                  type="button"
                  disabled={c.blocked}
                  onClick={() => {
                    const res = initiateOutgoingPhoneCall(save, c.id, 'voice');
                    onUpdateSave(res.save);
                    onOpenApp('calls');
                  }}
                  className="rounded-lg bg-emerald-600/80 px-2 py-1 text-[10px] font-bold text-white flex items-center gap-1 disabled:opacity-40"
                >
                  <Phone className="h-3 w-3" /> Call
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSave(toggleContactPrivacyState(save, c.id, 'mute'))
                  }
                  className={`rounded-md px-1.5 py-1 text-[10px] ${
                    c.muted ? 'bg-amber-500/25 text-amber-300' : 'bg-white/8 text-slate-400'
                  }`}
                >
                  {c.muted ? 'Muted' : 'Mute'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSave(toggleContactPrivacyState(save, c.id, 'block'))
                  }
                  className={`rounded-md px-1.5 py-1 text-[10px] ${
                    c.blocked ? 'bg-rose-500/30 text-rose-300' : 'bg-white/8 text-slate-400'
                  }`}
                >
                  {c.blocked ? 'Unblock' : 'Block'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
