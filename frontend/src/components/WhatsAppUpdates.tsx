import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  ExternalLink,
  Plus,
  Send,
  Info,
  MessageSquare,
  Sparkles,
  Trash2,
  X,
  Clock,
  CheckCircle2,
  CheckCheck,
  Link2,
} from 'lucide-react';
import {
  apiGetWhatsAppFeed,
  apiSyncWhatsAppChannels,
  apiAddWhatsAppChannel,
  apiDeleteWhatsAppChannel,
  apiIngestWhatsAppPost,
  apiTrackApplyClick,
} from '../api';
import type { WhatsAppChannelItem, WhatsAppFeedResponse, WhatsAppUpdateItem } from '../types';

interface WhatsAppUpdatesProps {
  onSelectCompanyForPitch: (companyName: string, role: string) => void;
  userId?: string;
  syncedAppliedIds?: string[];
  onSyncApplied?: (itemKey: string, active: boolean, metadata?: Record<string, any>) => void;
  onApplicationLogged?: () => void;
}

function getChannelInitials(name: string): string {
  const words = name
    .replace(/[-–|]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function formatRelativeDate(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const hrs = Math.max(0, Math.floor(ms / 3600000));
  if (hrs < 1) return 'Just now';
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const WhatsAppUpdates: React.FC<WhatsAppUpdatesProps> = ({
  onSelectCompanyForPitch,
  userId,
  syncedAppliedIds,
  onSyncApplied,
  onApplicationLogged,
}) => {
  const [feed, setFeed] = useState<WhatsAppFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [localAppliedIds, setLocalAppliedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('autoreach_applied_listings');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const appliedSet = useMemo(
    () => new Set(syncedAppliedIds !== undefined ? syncedAppliedIds : localAppliedIds),
    [syncedAppliedIds, localAppliedIds]
  );

  const handleToggleApplied = async (item: WhatsAppUpdateItem) => {
    const itemKey = `whatsapp:${item.id}`;
    const alreadyApplied = appliedSet.has(itemKey);

    if (alreadyApplied) {
      setLocalAppliedIds((prev) => prev.filter((id) => id !== itemKey));
      onSyncApplied?.(itemKey, false);
      setStatusNotice(`Removed "${item.company} — ${item.title}" from Openings Applied list.`);
      return;
    }

    const meta = {
      appliedAt: new Date().toISOString(),
      company: item.company,
      title: item.title,
      url: item.applyUrl || item.sourceUrl || item.channelUrl,
      locations: item.location ? [item.location] : ['India / Remote'],
      eligibleBatches: item.eligibleBatches,
      roleType: item.roleType,
      category: item.category,
      stipend: item.stipend || 'Not disclosed in post',
      channelName: item.channelName,
      descriptionSummary: item.extractedSummary,
      source: 'whatsapp',
      postedAt: item.postedAt,
    };

    setLocalAppliedIds((prev) => {
      const next = Array.from(new Set([...prev, itemKey]));
      try {
        localStorage.setItem('autoreach_applied_listings', JSON.stringify(next));
        const rawMeta = localStorage.getItem('autoreach_applied_meta');
        const parsedMeta = rawMeta ? JSON.parse(rawMeta) : {};
        parsedMeta[itemKey] = meta;
        localStorage.setItem('autoreach_applied_meta', JSON.stringify(parsedMeta));
      } catch {}
      return next;
    });

    onSyncApplied?.(itemKey, true, meta);

    if (userId) {
      try {
        await fetch('/api/applications/log-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            companyName: item.company,
            role: item.title,
            recipientEmail: `careers@${item.company.toLowerCase().replace(/[^a-z0-9]/g, '') || 'company'}.com`,
            emailSubject: `Application: ${item.title} at ${item.company}`,
            emailBody: `Applied via WhatsApp channel (${item.channelName}): ${meta.url}`,
            jobType: item.roleType,
            sourceType: 'PORTAL',
          }),
        });
        onApplicationLogged?.();
      } catch {}
    }

    setStatusNotice(`Marked "${item.company} — ${item.title}" as Applied! Added to Openings → Applied.`);
  };

  // Filters
  const [selectedChannelId, setSelectedChannelId] = useState<number | 'all'>('all');
  const [selectedBatch, setSelectedBatch] = useState<number | 'all'>('all');
  const [onlyJobDrops, setOnlyJobDrops] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Drawers: Add Channel + Paste Update
  const [showAddChannel, setShowAddChannel] = useState(false);
  const [newChannelUrl, setNewChannelUrl] = useState('');
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelMirror, setNewChannelMirror] = useState('');
  const [addingChannel, setAddingChannel] = useState(false);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteChannelId, setPasteChannelId] = useState<number | undefined>(undefined);
  const [pasteText, setPasteText] = useState('');
  const [extractingPaste, setExtractingPaste] = useState(false);

  const [expandedPostId, setExpandedPostId] = useState<number | null>(null);

  const loadFeed = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data: WhatsAppFeedResponse = await apiGetWhatsAppFeed();
      setFeed(data);
      if (data.channels.length > 0 && !pasteChannelId) {
        const dirChannel = data.channels.find((c) => c.syncMode === 'channel_directory') || data.channels[0];
        setPasteChannelId(dirChannel.id);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load WhatsApp updates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, []);

  const handleManualSync = async () => {
    setSyncing(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const data = await apiSyncWhatsAppChannels();
      setFeed(data);
      const added = data?.syncResult?.newlyAdded ?? 0;
      setStatusNotice(
        added > 0
          ? `Synced channels cleanly — ${added} new update${added === 1 ? '' : 's'} extracted.`
          : 'All channels synced cleanly. No newer posts since last check.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to refresh channels.');
    } finally {
      setSyncing(false);
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelUrl.trim()) return;
    setAddingChannel(true);
    setErrorMsg(null);
    try {
      const data = await apiAddWhatsAppChannel({
        channelUrl: newChannelUrl.trim(),
        name: newChannelName.trim() || undefined,
        telegramMirror: newChannelMirror.trim() || undefined,
      });
      setFeed(data);
      setNewChannelUrl('');
      setNewChannelName('');
      setNewChannelMirror('');
      setShowAddChannel(false);
      setStatusNotice(`Added channel "${data.channel?.name || 'WhatsApp Channel'}" cleanly.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add WhatsApp channel.');
    } finally {
      setAddingChannel(false);
    }
  };

  const handleDeleteChannel = async (channel: WhatsAppChannelItem) => {
    setErrorMsg(null);
    try {
      const data = await apiDeleteWhatsAppChannel(channel.id);
      setFeed(data);
      if (selectedChannelId === channel.id) setSelectedChannelId('all');
      setStatusNotice(`Removed "${channel.name}" from tracked channels.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete channel.');
    }
  };

  const handleIngestPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    setExtractingPaste(true);
    setErrorMsg(null);
    try {
      const data = await apiIngestWhatsAppPost({
        channelId: pasteChannelId,
        rawText: pasteText.trim(),
      });
      setFeed(data);
      setPasteText('');
      setShowPasteBox(false);
      setStatusNotice(
        `Extracted ${data.createdCount || 1} WhatsApp drop${(data.createdCount || 1) === 1 ? '' : 's'} into the feed.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not parse WhatsApp message.');
    } finally {
      setExtractingPaste(false);
    }
  };

  const filteredUpdates = useMemo(() => {
    const list = feed?.updates || [];
    const q = searchQuery.trim().toLowerCase();

    return list.filter((item) => {
      if (onlyJobDrops && !item.isJobDrop) return false;
      if (selectedChannelId !== 'all' && item.channelId !== selectedChannelId) return false;
      if (selectedBatch !== 'all' && !item.eligibleBatches.includes(selectedBatch)) return false;
      if (q) {
        const hay = `${item.company} ${item.title} ${item.channelName} ${item.extractedSummary} ${item.location || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [feed, onlyJobDrops, selectedChannelId, selectedBatch, searchQuery]);

  const channels = feed?.channels || [];
  const totalDrops = feed?.updates?.filter((u) => u.isJobDrop).length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header matching AutoReach section alignment */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-zinc-950">
            WhatsApp updates
          </h1>
          <p className="text-[13.5px] text-zinc-500 mt-0.5">
            Track trusted off-campus WhatsApp channels, auto-synced hiring feeds, and pasted community drops in one place.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              setShowPasteBox((v) => !v);
              setShowAddChannel(false);
            }}
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-[13px] font-medium text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Paste update</span>
          </button>

          <button
            onClick={() => {
              setShowAddChannel((v) => !v);
              setShowPasteBox(false);
            }}
            className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-[13px] font-medium text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add channel</span>
          </button>

          <button
            onClick={handleManualSync}
            disabled={syncing || loading}
            className="h-9 px-3.5 rounded-lg bg-[#141210] hover:bg-zinc-800 disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync feeds'}</span>
          </button>
        </div>
      </div>

      {/* Transparent Top Notice */}
      <div className="bg-[#FFFBEB] border border-[#F3E2A6] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
        <div className="text-[13px] text-zinc-800 leading-relaxed space-y-1">
          <p>
            <strong className="font-semibold text-zinc-950">How live WhatsApp channel tracking works:</strong>{' '}
            Channels with public web companion feeds (<strong>Krishan Kumar</strong> &amp; <strong>Arsh Goyal</strong>) sync automatically every 15 minutes with extracted batch eligibility and direct links.
          </p>
          <p className="text-zinc-700">
            WhatsApp-only broadcast channels (<strong>Apna College</strong>, <strong>Vishal&apos;s Community</strong>, and <strong>Job Opportunities</strong>) do not expose unauthenticated message streams publicly — open them with 1 click below or use <strong>Paste update</strong> to turn any forwarded WhatsApp message into a structured card shared cleanly here.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-800 flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-red-600 hover:text-red-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-900 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </span>
          <button onClick={() => setStatusNotice(null)} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Drawer: Add New WhatsApp Channel */}
      {showAddChannel && (
        <form onSubmit={handleAddChannel} className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-zinc-950">Add WhatsApp channel</h2>
            <button type="button" onClick={() => setShowAddChannel(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="url"
              required
              value={newChannelUrl}
              onChange={(e) => setNewChannelUrl(e.target.value)}
              placeholder="https://whatsapp.com/channel/..."
              className="h-9 px-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
            <input
              type="text"
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="Channel name (optional, auto-fetched)"
              className="h-9 px-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
            <input
              type="text"
              value={newChannelMirror}
              onChange={(e) => setNewChannelMirror(e.target.value)}
              placeholder="Telegram mirror handle (optional, e.g. hirastra)"
              className="h-9 px-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 focus:outline-none focus:border-zinc-400"
            />
          </div>
          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-[12px] text-zinc-500">
              Title, follower count &amp; avatar are fetched live from WhatsApp; adding a public Telegram mirror enables 15-min auto-sync.
            </p>
            <button
              type="submit"
              disabled={addingChannel}
              className="h-9 px-4 rounded-lg bg-[#141210] hover:bg-zinc-800 disabled:opacity-50 text-white text-[13px] font-medium cursor-pointer shrink-0"
            >
              {addingChannel ? 'Adding...' : 'Save channel'}
            </button>
          </div>
        </form>
      )}

      {/* Drawer: Paste / Forward Raw WhatsApp Update */}
      {showPasteBox && (
        <form onSubmit={handleIngestPaste} className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-zinc-950">Extract pasted WhatsApp update</h2>
            <button type="button" onClick={() => setShowPasteBox(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="text-[12.5px] font-medium text-zinc-600 shrink-0">Source channel:</label>
            <select
              value={pasteChannelId || ''}
              onChange={(e) => setPasteChannelId(Number(e.target.value))}
              className="h-9 px-3 rounded-lg border border-zinc-200 bg-white text-[13px] text-zinc-900 focus:outline-none focus:border-zinc-400"
            >
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="Paste one or more copied WhatsApp channel messages (separate multiple posts with ---)..."
            className="w-full p-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] text-zinc-500">
              Extracts company, role, batch eligibility (`2026`–`2029`), stipend, and apply URL cleanly.
            </p>
            <button
              type="submit"
              disabled={extractingPaste}
              className="h-9 px-4 rounded-lg bg-[#141210] hover:bg-zinc-800 disabled:opacity-50 text-white text-[13px] font-medium cursor-pointer shrink-0"
            >
              {extractingPaste ? 'Extracting...' : 'Parse & save update'}
            </button>
          </div>
        </form>
      )}

      {/* Tracked Channels Cards */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[13px] font-semibold uppercase tracking-wider text-zinc-500">
            Tracked channels ({channels.length})
          </h2>
          {feed?.lastSyncedAt && (
            <span className="text-[12px] text-zinc-400">
              Last checked {formatRelativeDate(feed.lastSyncedAt)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {channels.map((ch) => {
            const isSelected = selectedChannelId === ch.id;
            const isAuto = ch.syncMode === 'mirror_sync';
            return (
              <div
                key={ch.id}
                onClick={() => setSelectedChannelId(isSelected ? 'all' : ch.id)}
                className={`rounded-[12px] border p-3.5 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-[#FFFBEB]/60 border-[#EAB308]'
                    : 'bg-white border-zinc-200 hover:border-zinc-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ch.avatarUrl ? (
                      <img
                        src={ch.avatarUrl}
                        alt={ch.name}
                        className="w-9 h-9 rounded-full object-cover border border-zinc-200 shrink-0"
                      />
                    ) : (
                      <span className="w-9 h-9 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-700 text-[12px] font-bold flex items-center justify-center shrink-0">
                        {getChannelInitials(ch.name)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-zinc-950 truncate" title={ch.name}>
                        {ch.name}
                      </p>
                      <p className="text-[11.5px] text-zinc-500 truncate">
                        {ch.followerLabel || 'WhatsApp Channel'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <a
                      href={ch.channelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open in WhatsApp"
                      className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      onClick={() => handleDeleteChannel(ch)}
                      title="Remove channel"
                      className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {ch.description && (
                  <p className="text-[12px] text-zinc-600 line-clamp-2 leading-snug">
                    {ch.description}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1 border-t border-zinc-100 text-[11.5px]">
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      isAuto ? 'text-emerald-700' : 'text-zinc-500'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isAuto ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                    />
                    {isAuto ? `Auto-synced (${ch.updatesCount} posts)` : `Directory + Paste (${ch.updatesCount})`}
                  </span>
                  <span className="text-zinc-400 font-medium">
                    {isSelected ? 'Filtered' : 'Click to filter'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          {(['all', 2028, 2027, 2026] as const).map((b) => {
            const active = selectedBatch === b;
            return (
              <button
                key={String(b)}
                onClick={() => setSelectedBatch(b)}
                className={`h-[34px] px-3.5 rounded-full text-[13px] font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[#141210] border-[#141210] text-white'
                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                }`}
              >
                {b === 'all' ? `All batches (${totalDrops})` : `${b} batch`}
              </button>
            );
          })}

          <button
            onClick={() => setOnlyJobDrops((v) => !v)}
            className={`h-[34px] px-3.5 rounded-full text-[13px] font-medium border transition cursor-pointer ${
              !onlyJobDrops
                ? 'bg-[#FEF3C7] border-[#F3E2A6] text-zinc-900'
                : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {onlyJobDrops ? 'Hiring drops only' : 'Showing all posts'}
          </button>

          {selectedChannelId !== 'all' && (
            <button
              onClick={() => setSelectedChannelId('all')}
              className="h-[34px] px-3 rounded-full text-[12.5px] font-medium border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Clear channel filter</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="relative w-full lg:w-[260px]">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search company, role, channel..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-9 pl-8 pr-3 rounded-lg border border-zinc-200 bg-white text-[13.5px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />
        </div>
      </div>

      {/* Updates List */}
      {loading ? (
        <div className="py-12 text-center bg-white border border-zinc-200 rounded-[14px]">
          <RefreshCw className="h-6 w-6 text-zinc-400 mx-auto mb-2 animate-spin" />
          <p className="text-[13.5px] font-medium text-zinc-700">Loading WhatsApp channel updates...</p>
        </div>
      ) : filteredUpdates.length === 0 ? (
        <div className="py-12 text-center bg-white border border-zinc-200 rounded-[14px] px-4">
          <MessageSquare className="h-7 w-7 text-zinc-300 mx-auto mb-2" />
          <p className="text-[14px] font-semibold text-zinc-800">No matching WhatsApp updates yet</p>
          <p className="text-[12.5px] text-zinc-500 mt-1 max-w-md mx-auto">
            Click <strong>Sync feeds</strong> to pull the latest mirror drops, or copy a message from any WhatsApp channel and click <strong>Paste update</strong> above.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUpdates.map((item: WhatsAppUpdateItem) => {
            const isExpanded = expandedPostId === item.id;
            return (
              <div
                key={item.id}
                className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-[14px] p-4 sm:p-5 transition"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap text-[12px]">
                      <span className="font-semibold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded-md">
                        {item.channelName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md border border-zinc-200 text-zinc-600 font-medium">
                        {item.roleType}
                      </span>
                      {item.eligibleBatches.map((b) => (
                        <span
                          key={b}
                          className="px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] font-semibold"
                        >
                          {b}
                        </span>
                      ))}
                      {item.ingestedBy === 'pasted' && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-medium">
                          Pasted drop
                        </span>
                      )}
                      <span className="text-zinc-400 inline-flex items-center gap-1 ml-auto md:ml-0">
                        <Clock className="w-3 h-3" />
                        {formatRelativeDate(item.postedAt)}
                      </span>
                    </div>

                    <h3 className="text-[15px] font-semibold text-zinc-950 leading-snug">
                      {item.company} — {item.title}
                    </h3>

                    <p className="text-[13px] text-zinc-600 leading-relaxed">
                      {item.extractedSummary}
                    </p>

                    {(item.stipend || item.location || item.deadlineLabel) && (
                      <div className="flex items-center gap-3 flex-wrap pt-1 text-[12px] text-zinc-500">
                        {item.location && <span>Location: <strong className="font-medium text-zinc-700">{item.location}</strong></span>}
                        {item.stipend && <span>Comp: <strong className="font-medium text-zinc-700">{item.stipend}</strong></span>}
                        {item.deadlineLabel && (
                          <span className="text-[#B45309] font-medium">{item.deadlineLabel}</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {item.applyUrl && (
                      <a
                        href={item.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => apiTrackApplyClick()}
                        className="h-9 px-3.5 rounded-lg bg-[#141210] hover:bg-zinc-800 text-white text-[13px] font-medium inline-flex items-center gap-1.5"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Apply</span>
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    )}
                    <button
                      onClick={() => handleToggleApplied(item)}
                      className={`h-9 px-3 rounded-lg border text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        appliedSet.has(`whatsapp:${item.id}`)
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                          : 'border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-800'
                      }`}
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>{appliedSet.has(`whatsapp:${item.id}`) ? 'Applied' : 'Mark applied'}</span>
                    </button>
                    <button
                      onClick={() => onSelectCompanyForPitch(item.company, item.title)}
                      className="h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-[13px] font-medium text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Cold email</span>
                    </button>
                    <button
                      onClick={() => setExpandedPostId(isExpanded ? null : item.id)}
                      className="h-9 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-[12px] font-medium text-zinc-600 cursor-pointer"
                    >
                      {isExpanded ? 'Hide raw' : 'Full post'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-zinc-100">
                    <pre className="whitespace-pre-wrap font-sans text-[12.5px] text-zinc-700 bg-zinc-50 border border-zinc-200/80 rounded-lg p-3 leading-relaxed">
                      {item.rawMessage}
                    </pre>
                    {item.sourceUrl && (
                      <div className="mt-2 flex justify-end">
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[12px] text-zinc-500 hover:text-zinc-900 inline-flex items-center gap-1"
                        >
                          <span>View original channel post</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
