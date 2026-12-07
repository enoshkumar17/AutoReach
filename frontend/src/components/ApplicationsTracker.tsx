import React, { useState } from 'react';
import type { Application } from '../types';
import {
  Search,
  Mail,
  Calendar,
  Eye,
  Trash2,
  X,
  RefreshCw,
  CheckCircle2,
  Download,
  Send,
  Clock,
  LayoutGrid,
  List,
} from 'lucide-react';

interface ApplicationsTrackerProps {
  applications: Application[];
  onStatusChange: (id: number, newStatus: Application['status']) => void;
  onDeleteApplication: (id: number) => void;
  onApplicationsUpdated?: (apps: Application[]) => void;
}

const STATUS_BADGE_MAP: Record<Application['status'], { label: string; cls: string }> = {
  DRAFT: { label: 'Draft', cls: 'bg-zinc-100 text-zinc-600 border-zinc-200' },
  SENT: { label: 'Sent', cls: 'bg-zinc-100 text-zinc-700 border-zinc-200' },
  FOLLOW_UP_DUE: { label: 'Follow-Up Due', cls: 'bg-[#FFF8E1] text-amber-900 border-[#F3E2A6]' },
  REPLIED: { label: 'Replied', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  INTERVIEW: { label: 'Interview', cls: 'bg-zinc-900 text-white border-zinc-900' },
  REJECTED: { label: 'Closed / No', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const ApplicationsTracker: React.FC<ApplicationsTrackerProps> = ({
  applications,
  onStatusChange,
  onDeleteApplication,
  onApplicationsUpdated,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [selectedAppForView, setSelectedAppForView] = useState<Application | null>(null);
  const [selectedAppForFollowup, setSelectedAppForFollowup] = useState<Application | null>(null);
  const [followupText, setFollowupText] = useState('');
  const [isSendingFollowup, setIsSendingFollowup] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  // Metrics
  const total = applications.length;
  const sent = applications.filter((a) => a.status === 'SENT').length;
  const followUpDue = applications.filter((a) => a.status === 'FOLLOW_UP_DUE').length;
  const replied = applications.filter((a) => a.status === 'REPLIED').length;
  const interview = applications.filter((a) => a.status === 'INTERVIEW').length;
  const responseRate = total > 0 ? Math.round(((replied + interview) / total) * 100) : 0;

  // Filtered applications
  const q = searchTerm.toLowerCase().trim();
  const filtered = applications.filter((app) => {
    const matchesSearch =
      !q ||
      app.companyName.toLowerCase().includes(q) ||
      app.role.toLowerCase().includes(q) ||
      app.recipientEmail.toLowerCase().includes(q) ||
      (app.recipientName && app.recipientName.toLowerCase().includes(q)) ||
      (app.notes && app.notes.toLowerCase().includes(q));

    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleCheckReplies = async () => {
    setIsSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch('/api/applications/check-replies', { method: 'POST' });
      const data = await res.json();
      if (data.applications && onApplicationsUpdated) {
        onApplicationsUpdated(data.applications);
      }
      setSyncMsg(data.message || 'Inbox check complete.');
      setTimeout(() => setSyncMsg(null), 5000);
    } catch (err: any) {
      setSyncMsg(err.message || 'Failed to check replies.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOpenFollowupModal = (app: Application) => {
    setSelectedAppForFollowup(app);
    const recipientSalutation = app.recipientName ? `Hi ${app.recipientName}` : `Hi ${app.companyName} Team`;
    setFollowupText(`${recipientSalutation},

I wanted to quickly follow up on my note below regarding the ${app.role} opportunity. I remain very interested in contributing to ${app.companyName}'s engineering team.

Please let me know if you might have 5–10 minutes for a brief chat this week.

Best regards,`);
  };

  const handleSendFollowup = async () => {
    if (!selectedAppForFollowup) return;
    setIsSendingFollowup(true);

    try {
      const res = await fetch(`/api/applications/${selectedAppForFollowup.id}/follow-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customBody: followupText }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch follow-up.');

      setSyncMsg(`Follow-up sent to ${selectedAppForFollowup.recipientEmail}. Thread updated.`);
      if (onApplicationsUpdated) {
        const refreshRes = await fetch('/api/applications');
        const refreshData = await refreshRes.json();
        if (refreshData.applications) onApplicationsUpdated(refreshData.applications);
      }

      setSelectedAppForFollowup(null);
      setTimeout(() => setSyncMsg(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Error sending follow-up');
    } finally {
      setIsSendingFollowup(false);
    }
  };

  const handleExportCSV = () => {
    if (applications.length === 0) return;
    const headers = ['Company', 'Role', 'Recipient Email', 'Recipient Name', 'Status', 'Sent Date', 'Notes'];
    const rows = applications.map((a) => [
      `"${a.companyName}"`,
      `"${a.role}"`,
      `"${a.recipientEmail}"`,
      `"${a.recipientName || ''}"`,
      `"${a.status}"`,
      `"${a.sentAt ? new Date(a.sentAt).toLocaleDateString() : ''}"`,
      `"${(a.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `autoreach_applications_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportJson = () => {
    if (applications.length === 0) return;
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(applications, null, 2)
    )}`;
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute(
      'download',
      `autoreach_applications_backup_${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <section className="w-full space-y-5 font-sans text-zinc-900">
      {/* Section Header + Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-900">
            Your applications &amp; sent emails
          </h2>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Track sent cold emails, reply sentiment, and 5-day threaded follow-ups in one place.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* List / Kanban View Switcher */}
          <div className="flex rounded-lg bg-white p-0.5 border border-zinc-200">
            <button
              onClick={() => setViewMode('list')}
              title="List View"
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'list' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              title="Board View"
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'kanban' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Board</span>
            </button>
          </div>

          <button
            onClick={handleCheckReplies}
            disabled={isSyncing}
            className="h-8 px-3 rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-zinc-600' : 'text-zinc-500'}`} />
            <span>{isSyncing ? 'Checking...' : 'Check for replies'}</span>
          </button>

          {applications.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleExportCSV}
                title="Export applications as CSV"
                className="h-8 px-2.5 rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                onClick={handleExportJson}
                title="Export backup as JSON"
                className="h-8 px-2.5 rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {syncMsg && (
        <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-zinc-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{syncMsg}</span>
        </div>
      )}

      {/* Balanced 5-Metric Summary Bar */}
      <div className="bg-white border border-zinc-200 rounded-[12px] grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 tabular-nums">
        <div className="p-3.5 flex flex-col justify-between gap-1">
          <span className="text-[11.5px] text-zinc-500 block">Total pitches</span>
          <div className="text-lg font-bold text-zinc-900">{total}</div>
        </div>
        <div className="p-3.5 flex flex-col justify-between gap-1">
          <span className="text-[11.5px] text-zinc-500 block">Awaiting reply</span>
          <div className="text-lg font-bold text-zinc-700">{sent}</div>
        </div>
        <div className="p-3.5 flex flex-col justify-between gap-1">
          <span className="text-[11.5px] text-amber-800 block">Follow-up due</span>
          <div className="text-lg font-bold text-amber-700">{followUpDue}</div>
        </div>
        <div className="p-3.5 flex flex-col justify-between gap-1">
          <span className="text-[11.5px] text-zinc-500 block">Replies &amp; offers</span>
          <div className="text-lg font-bold text-emerald-700">{replied + interview}</div>
        </div>
        <div className="p-3.5 col-span-2 sm:col-span-1 flex flex-col justify-between gap-1">
          <span className="text-[11.5px] text-zinc-500 block">Response rate</span>
          <div className="text-lg font-bold text-zinc-900">{responseRate}%</div>
        </div>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'ALL', label: 'All' },
            { id: 'SENT', label: 'Awaiting' },
            { id: 'FOLLOW_UP_DUE', label: 'Follow-up due' },
            { id: 'REPLIED', label: 'Replied' },
            { id: 'INTERVIEW', label: 'Interview' },
            { id: 'REJECTED', label: 'Closed' },
          ].map((st) => {
            const active = statusFilter === st.id;
            return (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id)}
                className={`h-8 px-3 rounded-full text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[#18181B] border-[#18181B] text-white'
                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-[250px]">
          <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search company, recruiter, or role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-8 bg-white border border-zinc-200 rounded-lg pl-8 pr-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {/* KANBAN VIEW */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { id: 'SENT', title: 'Sent (Awaiting)', items: filtered.filter((a) => a.status === 'SENT') },
            { id: 'FOLLOW_UP_DUE', title: 'Follow-Up Due', items: filtered.filter((a) => a.status === 'FOLLOW_UP_DUE') },
            { id: 'REPLIED', title: 'Replies / Q&A', items: filtered.filter((a) => a.status === 'REPLIED') },
            { id: 'INTERVIEW', title: 'Interviews', items: filtered.filter((a) => a.status === 'INTERVIEW') },
          ].map((col) => (
            <div key={col.id} className="bg-white border border-zinc-200 rounded-[14px] p-3.5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100">
                <span className="text-xs font-semibold text-zinc-800">{col.title}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 font-medium">
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {col.items.length === 0 ? (
                  <p className="text-xs text-zinc-400 text-center py-6">None here</p>
                ) : (
                  col.items.map((app) => (
                    <div
                      key={app.id}
                      className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-lg p-3 space-y-1.5 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-zinc-900 truncate">
                          {app.companyName}
                        </span>
                        {app.sentiment === 'INTERVIEW' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200 shrink-0">
                            Invite
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 truncate">{app.role}</p>
                      <p className="text-[11px] font-mono text-zinc-400 truncate">
                        {app.recipientName ? `${app.recipientName} · ` : ''}
                        {app.recipientEmail}
                      </p>

                      <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100 text-[11px] text-zinc-400">
                        <span>
                          {new Date(app.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleOpenFollowupModal(app)}
                            title="Send follow-up"
                            className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                          >
                            <Send className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => setSelectedAppForView(app)}
                            title="View email"
                            className="p-1 text-zinc-500 hover:text-zinc-900 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* LIST VIEW */
        <div className="bg-white border border-zinc-200 rounded-[14px] overflow-hidden">
          {filtered.length === 0 ? (
            <div className="py-12 px-5 text-center">
              <p className="text-sm font-semibold text-zinc-900 mb-1">
                {applications.length === 0 ? 'No emails or applications logged yet' : 'No matching applications'}
              </p>
              <p className="text-xs sm:text-[13px] text-zinc-500 max-w-md mx-auto leading-relaxed">
                {applications.length === 0
                  ? 'Emails you draft and send above automatically show up here. We surface follow-up reminders after 5 days without a reply, and let you inspect threads, update status, or export CSV/JSON.'
                  : 'Try clearing your search box or switching the status filter above.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {filtered.map((app) => {
                const badge = STATUS_BADGE_MAP[app.status] || STATUS_BADGE_MAP.SENT;
                return (
                  <div
                    key={app.id}
                    className="p-4 sm:px-5 hover:bg-[#FFFBEB] transition flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-semibold text-sm text-zinc-900">{app.companyName}</span>
                        <span className="text-sm text-zinc-500">· {app.role}</span>
                        <span className={`text-[11.5px] px-2.5 py-0.5 rounded-md font-medium border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {app.sentiment === 'INTERVIEW' && (
                          <span className="text-[11.5px] px-2 py-0.5 rounded-md font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Interview Signal
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3.5 text-xs text-zinc-500 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 font-mono text-zinc-700">
                          <Mail className="h-3.5 w-3.5 text-zinc-400" />
                          {app.recipientName ? `${app.recipientName} <${app.recipientEmail}>` : app.recipientEmail}
                        </span>

                        <span className="inline-flex items-center gap-1 text-zinc-400">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(app.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>

                        {app.followUpCount && app.followUpCount > 0 ? (
                          <span className="text-zinc-500 font-medium">
                            · {app.followUpCount} follow-up{app.followUpCount > 1 ? 's' : ''} sent
                          </span>
                        ) : null}
                      </div>

                      {app.notes && (
                        <p className="text-xs text-zinc-700 bg-zinc-50 px-3 py-1.5 rounded-lg border border-zinc-200 max-w-2xl truncate font-mono">
                          {app.notes}
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        onClick={() => handleOpenFollowupModal(app)}
                        title="Send threaded follow-up bump"
                        className="h-8 px-3 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Clock className="h-3.5 w-3.5 text-zinc-500" />
                        <span>Follow-Up</span>
                      </button>

                      <select
                        value={app.status}
                        onChange={(e) => onStatusChange(app.id, e.target.value as Application['status'])}
                        aria-label={`Status for ${app.companyName}`}
                        className="h-8 rounded-lg bg-white border border-zinc-200 text-xs text-zinc-800 px-2.5 focus:outline-none focus:border-zinc-400 cursor-pointer"
                      >
                        <option value="SENT">Sent (Awaiting)</option>
                        <option value="FOLLOW_UP_DUE">Follow-Up Due</option>
                        <option value="REPLIED">Replied</option>
                        <option value="INTERVIEW">Interview</option>
                        <option value="REJECTED">Soft Rejection</option>
                      </select>

                      <button
                        onClick={() => setSelectedAppForView(app)}
                        title="View sent email"
                        className="h-8 w-8 rounded-lg bg-white hover:bg-zinc-100 border border-zinc-200 text-zinc-600 inline-flex items-center justify-center transition cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      <button
                        onClick={() => onDeleteApplication(app.id)}
                        title="Delete record"
                        className="h-8 w-8 rounded-lg bg-white hover:bg-rose-50 border border-zinc-200 text-zinc-400 hover:text-rose-700 hover:border-rose-200 inline-flex items-center justify-center transition cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Follow-Up Composer Modal */}
      {selectedAppForFollowup && (
        <div
          className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedAppForFollowup(null)}
        >
          <div
            className="bg-white border border-zinc-200 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="font-semibold text-zinc-900 text-base">Send Threaded Follow-Up</h3>
                <p className="text-xs text-zinc-500 font-mono mt-0.5">
                  To: {selectedAppForFollowup.recipientEmail} ({selectedAppForFollowup.companyName})
                </p>
              </div>
              <button
                onClick={() => setSelectedAppForFollowup(null)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs text-zinc-600 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200">
              Replies directly inside the original email thread in the recruiter&apos;s inbox.
            </div>

            <textarea
              rows={7}
              value={followupText}
              onChange={(e) => setFollowupText(e.target.value)}
              className="w-full rounded-xl bg-white border border-zinc-200 p-3.5 text-sm text-zinc-900 focus:outline-none focus:border-zinc-400 font-sans leading-relaxed"
            />

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-zinc-400">Your uploaded resume PDF will be attached</span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedAppForFollowup(null)}
                  className="px-4 py-2 rounded-lg border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 text-xs sm:text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSendFollowup}
                  disabled={isSendingFollowup}
                  className="px-5 py-2 rounded-lg bg-[#F5B400] hover:bg-[#E5A700] text-zinc-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSendingFollowup ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send Follow-Up Bump
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* View Sent Email Modal */}
      {selectedAppForView && (
        <div
          className="fixed inset-0 z-50 bg-zinc-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedAppForView(null)}
        >
          <div
            className="bg-white border border-zinc-200 rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3.5">
              <div>
                <h3 className="font-semibold text-zinc-900 text-base">
                  Application to {selectedAppForView.companyName}
                </h3>
                <p className="text-xs text-zinc-500 font-mono mt-0.5">
                  To: {selectedAppForView.recipientEmail}
                </p>
              </div>
              <button
                onClick={() => setSelectedAppForView(null)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-sm bg-zinc-50 p-3 rounded-lg border border-zinc-200">
              <span className="text-zinc-500 font-medium">Subject: </span>
              <span className="text-zinc-900 font-medium">{selectedAppForView.emailSubject}</span>
            </div>

            <div className="flex-1 overflow-y-auto bg-white p-4 rounded-lg border border-zinc-200 text-sm text-zinc-800 whitespace-pre-wrap font-sans leading-relaxed">
              {selectedAppForView.emailBody}
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedAppForView(null)}
                className="px-4 py-2 rounded-lg bg-[#18181B] text-white hover:bg-black text-xs sm:text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
