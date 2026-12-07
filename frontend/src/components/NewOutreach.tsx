import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Copy,
  ExternalLink,
  Check,
  Play,
  Trash2,
} from 'lucide-react';
import { getStoredToken } from '../api';
import type {
  CandidateProfile,
  ExtractedOutreach,
  Application,
  Project,
  PitchStyle,
  BatchItem,
  QuotaInfo,
} from '../types';

export interface PitchStyleOption {
  id: PitchStyle;
  label: string;
  shortLabel: string;
  badge?: string;
  description: string;
}

export const PITCH_STYLE_OPTIONS: PitchStyleOption[] = [
  {
    id: 'five-line-founder',
    label: 'Short and direct',
    shortLabel: 'Short and direct',
    badge: 'Recommended',
    description: 'Strictly 5 punchy lines (<60 words) highlighting your strongest project.',
  },
  {
    id: 'short-casual',
    label: 'Friendly',
    shortLabel: 'Friendly',
    description: 'Warm and conversational coffee-chat tone for fast referral checks.',
  },
  {
    id: 'proof-of-work',
    label: 'Formal',
    shortLabel: 'Formal',
    description: 'Polished technical pitch emphasizing repository proof and architectural skill.',
  },
];

interface NewOutreachProps {
  profile: CandidateProfile | null;
  projects?: Project[];
  onApplicationSent: (app: Application) => void;
  onNavigateToSettings: () => void;
  hasGeminiKey: boolean;
  hasGmailConfig: boolean;
  prefilledCompany?: string | null;
  prefilledRole?: string | null;
  onClearPrefilled?: () => void;
}

export const NewOutreach: React.FC<NewOutreachProps> = ({
  profile,
  onApplicationSent,
  onNavigateToSettings,
  hasGeminiKey,
  hasGmailConfig,
  prefilledCompany,
  prefilledRole,
  onClearPrefilled,
}) => {
  // Outreach mode: 'single' (One recruiter) vs 'batch' (Many at once)
  const [outreachMode, setOutreachMode] = useState<'single' | 'batch'>('single');
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Style formula
  const [pitchStyle, setPitchStyle] = useState<PitchStyle>('five-line-founder');
  const [customInstructions, setCustomInstructions] = useState<string>(() => {
    return localStorage.getItem('autoreach_custom_instructions') || '';
  });
  const [showCustomizer, setShowCustomizer] = useState<boolean>(false);
  const [tempInstructions, setTempInstructions] = useState<string>('');

  // Input states
  const [inputType, setInputType] = useState<'screenshot' | 'text'>('screenshot');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractStep, setExtractStep] = useState<string>('Analyzing post...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Single Draft state
  const [draft, setDraft] = useState<ExtractedOutreach | null>(null);
  const [sourceType, setSourceType] = useState<'SCREENSHOT' | 'TEXT'>('SCREENSHOT');
  const [attachResume, setAttachResume] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [lastSentRecipient, setLastSentRecipient] = useState<string>('');

  // Batch Staging Queue state
  const [batchQueue, setBatchQueue] = useState<BatchItem[]>([]);
  const [batchConfidenceNotes, setBatchConfidenceNotes] = useState<string | null>(null);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  const stopBatchRef = useRef(false);
  const pauseBatchRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Safe Quota state
  const [quotaInfo, setQuotaInfo] = useState<QuotaInfo | null>(null);

  const fetchQuotaInfo = async () => {
    if (!getStoredToken()) return;
    try {
      const res = await fetch('/api/applications');
      if (res.ok) {
        const data = await res.json();
        if (data.quotaInfo) {
          setQuotaInfo(data.quotaInfo);
        }
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchQuotaInfo();
  }, []);

  // If prefilled company came from Openings Feed / Radar
  useEffect(() => {
    if (prefilledCompany) {
      setInputType('text');
      setPastedText(
        `Company: ${prefilledCompany}\nRole: ${prefilledRole || 'Software Engineering Intern'}\nApplying directly to engineering team for open internship opportunities.`
      );
      if (onClearPrefilled) {
        onClearPrefilled();
      }
    }
  }, [prefilledCompany, prefilledRole, onClearPrefilled]);

  // Global clipboard listener for Ctrl+V image pasting
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // Don't intercept if user is typing in a textarea or text input
      const target = e.target as HTMLElement;
      if (target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && (target as HTMLInputElement).type === 'text')) {
        return;
      }

      if (e.clipboardData && e.clipboardData.files.length > 0) {
        const file = e.clipboardData.files[0];
        if (file.type.startsWith('image/')) {
          e.preventDefault();
          setInputType('screenshot');
          setSelectedFile(file);
          setPreviewUrl(URL.createObjectURL(file));
          setErrorMsg(null);
        }
      } else if (e.clipboardData && e.clipboardData.getData('text')) {
        const text = e.clipboardData.getData('text');
        if (text && text.trim().length > 10 && currentStep === 1) {
          setInputType('text');
          setPastedText(text);
          setErrorMsg(null);
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [currentStep]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setInputType('screenshot');
      setErrorMsg(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.type.startsWith('image/')) {
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
        setInputType('screenshot');
        setErrorMsg(null);
      } else {
        setErrorMsg('Please drop an image file (PNG, JPG, WebP).');
      }
    }
  };

  // Extract Single or Batch
  const handleExtractAndDraft = async (overrideStyle?: PitchStyle) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!hasGeminiKey) {
      setErrorMsg('Gemini API key is missing. Please configure it in Settings first.');
      return;
    }

    if (inputType === 'screenshot' && !selectedFile) {
      setErrorMsg('Please upload, drop, or press Ctrl+V to paste a screenshot.');
      return;
    }

    if (inputType === 'text' && !pastedText.trim()) {
      setErrorMsg('Please paste the job announcement text first.');
      return;
    }

    setIsExtracting(true);
    setExtractStep('Reading post details...');

    const timer1 = setTimeout(() => {
      setExtractStep('Matching portfolio projects...');
    }, 600);

    const timer2 = setTimeout(() => {
      setExtractStep('Writing tailored email...');
    }, 1400);

    try {
      const formData = new FormData();
      if (inputType === 'screenshot' && selectedFile) {
        formData.append('screenshot', selectedFile);
      } else {
        formData.append('text', pastedText);
      }
      formData.append('pitchStyle', overrideStyle || pitchStyle);
      if (customInstructions.trim()) {
        formData.append('customInstructions', customInstructions.trim());
      }

      if (outreachMode === 'single') {
        const res = await fetch('/api/extract', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to extract information from post.');

        setDraft(data.data);
        setSourceType(data.sourceType || (inputType === 'screenshot' ? 'SCREENSHOT' : 'TEXT'));
        setCurrentStep(2);
      } else {
        // Batch Mode
        const res = await fetch('/api/extract/batch', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to scan list of companies.');

        const stagedList: BatchItem[] = (data.data?.companies || []).map(
          (c: any, idx: number) => ({
            id: `batch-${Date.now()}-${idx}`,
            companyName: c.companyName,
            url: c.url,
            domain: c.domain,
            recipientEmail: c.recipientEmail || '',
            emailPatterns: c.emailPatterns || [
              `careers@${c.domain || 'company.com'}`,
              `recruiting@${c.domain || 'company.com'}`,
              `internships@${c.domain || 'company.com'}`,
              `jobs@${c.domain || 'company.com'}`,
            ],
            role: c.role || 'Software Engineering Intern',
            jobType: c.jobType || 'Internship',
            matchedProjects: c.matchedProjects || [],
            emailSubject: c.emailSubject,
            emailBody: c.emailBody,
            status: 'PENDING',
          })
        );

        setBatchQueue(stagedList);
        setBatchConfidenceNotes(data.data?.confidenceNotes || `Extracted ${stagedList.length} companies.`);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Something went wrong while analyzing the job posting.');
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      setIsExtracting(false);
      setExtractStep('Analyzing post...');
    }
  };

  // Re-generate variation or switch style in Step 2
  const handleRegenerateWithStyle = (newStyle: PitchStyle) => {
    setPitchStyle(newStyle);
    handleExtractAndDraft(newStyle);
  };

  const handleCopyPitch = () => {
    if (!draft) return;
    const fullText = `To: ${draft.recipientEmail}\nSubject: ${draft.emailSubject}\n\n${draft.emailBody}`;
    navigator.clipboard.writeText(fullText);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  const handleOpenInGmailWeb = async () => {
    if (!draft) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!draft.recipientEmail || !draft.recipientEmail.includes('@')) {
      setErrorMsg('Recipient email is required to open Gmail compose.');
      return;
    }

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
      draft.recipientEmail
    )}&su=${encodeURIComponent(draft.emailSubject)}&body=${encodeURIComponent(draft.emailBody)}`;
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');

    try {
      const res = await fetch('/api/applications/log-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: draft.companyName,
          recipientName: draft.recipientName,
          recipientEmail: draft.recipientEmail,
          role: draft.role,
          jobType: draft.jobType,
          emailSubject: draft.emailSubject,
          emailBody: draft.emailBody,
          matchedProjects: draft.matchedProjects,
          sourceType,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setLastSentRecipient(draft.recipientEmail);
        setCurrentStep(3);
        if (data.application) {
          onApplicationSent(data.application);
          fetchQuotaInfo();
        }
      }
    } catch (_) {}
  };

  // Send Single Outreach Email
  const handleSendSingleEmail = async () => {
    if (!draft) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!draft.recipientEmail || !draft.recipientEmail.includes('@')) {
      setErrorMsg('Recipient email is required. Please type an email address or choose a suggested alias.');
      return;
    }

    if (!hasGmailConfig) {
      // If Gmail app credentials aren't configured, fall back gracefully to native Gmail Web compose
      handleOpenInGmailWeb();
      return;
    }

    setIsSending(true);

    try {
      const res = await fetch('/api/applications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: draft.companyName,
          recipientName: draft.recipientName,
          recipientEmail: draft.recipientEmail,
          role: draft.role,
          jobType: draft.jobType,
          emailSubject: draft.emailSubject,
          emailBody: draft.emailBody,
          matchedProjects: draft.matchedProjects,
          sourceType,
          attachResume,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to dispatch email.');

      setLastSentRecipient(draft.recipientEmail);
      setCurrentStep(3);
      onApplicationSent(data.application);
      fetchQuotaInfo();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred while sending email.');
    } finally {
      setIsSending(false);
    }
  };

  const handleResetForNewEmail = () => {
    setDraft(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setPastedText('');
    setCurrentStep(1);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // -------------------------------------------------------------
  // Batch Queue Handlers
  // -------------------------------------------------------------
  const handleUpdateBatchItem = (id: string, updates: Partial<BatchItem>) => {
    setBatchQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  const handleDeleteBatchItem = (id: string) => {
    setBatchQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSendSingleBatchItem = async (item: BatchItem) => {
    if (!item.recipientEmail || !item.recipientEmail.includes('@')) {
      alert(`Please enter a valid recipient email address for ${item.companyName} before sending.`);
      return;
    }

    handleUpdateBatchItem(item.id, { status: 'SENDING' });

    try {
      const res = await fetch('/api/applications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: item.companyName,
          recipientEmail: item.recipientEmail,
          role: item.role,
          jobType: item.jobType,
          emailSubject: item.emailSubject,
          emailBody: item.emailBody,
          matchedProjects: item.matchedProjects,
          sourceType: 'SCREENSHOT',
          attachResume,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send.');

      handleUpdateBatchItem(item.id, { status: 'SENT' });
      onApplicationSent(data.application);
      fetchQuotaInfo();
    } catch (err: any) {
      handleUpdateBatchItem(item.id, {
        status: 'FAILED',
        errorMessage: err.message || 'Send failed',
      });
    }
  };

  const startSafeBatchDispatch = async () => {
    if (!hasGmailConfig) {
      setErrorMsg('Gmail credentials are required to dispatch batch emails. Check Settings.');
      return;
    }

    stopBatchRef.current = false;
    pauseBatchRef.current = false;

    const pendingItems = batchQueue.filter(
      (item) => item.status === 'PENDING' && item.recipientEmail && item.recipientEmail.includes('@')
    );

    if (pendingItems.length === 0) {
      alert('Please provide a recipient email for at least one company in the queue.');
      return;
    }

    setIsBatchRunning(true);

    for (let i = 0; i < pendingItems.length; i++) {
      if (stopBatchRef.current) break;

      while (pauseBatchRef.current) {
        await new Promise((r) => setTimeout(r, 1000));
        if (stopBatchRef.current) break;
      }
      if (stopBatchRef.current) break;

      const currentItem = pendingItems[i];
      handleUpdateBatchItem(currentItem.id, { status: 'SENDING' });

      try {
        const res = await fetch('/api/applications/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            companyName: currentItem.companyName,
            recipientEmail: currentItem.recipientEmail,
            role: currentItem.role,
            jobType: currentItem.jobType,
            emailSubject: currentItem.emailSubject,
            emailBody: currentItem.emailBody,
            matchedProjects: currentItem.matchedProjects,
            sourceType: 'SCREENSHOT',
            attachResume,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Batch item failed.');

        handleUpdateBatchItem(currentItem.id, { status: 'SENT' });
        onApplicationSent(data.application);
        fetchQuotaInfo();
      } catch (err: any) {
        handleUpdateBatchItem(currentItem.id, {
          status: 'FAILED',
          errorMessage: err.message || 'Failed',
        });
      }

      // Safe pause between emails
      if (i < pendingItems.length - 1 && !stopBatchRef.current) {
        await new Promise((r) => setTimeout(r, 15000));
      }
    }

    setIsBatchRunning(false);
  };

  const handleOpenCustomizer = () => {
    setTempInstructions(customInstructions);
    setShowCustomizer(true);
  };

  const handleSaveCustomizer = () => {
    setCustomInstructions(tempInstructions);
    localStorage.setItem('autoreach_custom_instructions', tempInstructions);
    setShowCustomizer(false);
  };

  const activeStyleOption =
    PITCH_STYLE_OPTIONS.find((s) => s.id === pitchStyle) || PITCH_STYLE_OPTIONS[0];

  return (
    <div className="w-full font-sans text-[#18181B]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#18181B] m-0 mb-1">
            Outreach &amp; Applications
          </h1>
          <div className="text-zinc-500 text-sm sm:text-[15px]">
            Paste a recruiter’s post to draft and send a concise email, then track every sent pitch and follow-up below.
          </div>
        </div>

        <div className="text-left sm:text-right text-xs sm:text-[13px] text-zinc-500 shrink-0 tabular-nums">
          Emails today: <b className="text-[#18181B] font-semibold">{quotaInfo?.sentToday ?? 0}</b> of{' '}
          {quotaInfo?.dailySafeLimit || 20}
          <div className="text-[12px] text-zinc-400">20 a day keeps your inbox out of spam</div>
        </div>
      </div>

      {/* 3-Step Pill Bar */}
      <div className="flex items-center gap-2.5 my-5 overflow-x-auto pb-1 scrollbar-none">
        <button
          type="button"
          onClick={() => {
            if (currentStep > 1) setCurrentStep(1);
          }}
          className={`flex items-center gap-2.5 py-2 px-4 rounded-full border text-sm font-medium transition cursor-pointer ${
            currentStep === 1
              ? 'bg-[#141210] border-[#141210] text-white shadow-xs'
              : 'bg-white border-[#E5E0D2] text-[#6A665C] hover:bg-[#F6F3EA]'
          }`}
        >
          <b
            className={`w-[22px] h-[22px] rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
              currentStep === 1 ? 'bg-[#F5B400] text-[#141210]' : 'bg-[#EFEBDF] text-[#5A564D]'
            }`}
          >
            1
          </b>
          <span>Paste the post</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (draft) setCurrentStep(2);
          }}
          disabled={!draft}
          className={`flex items-center gap-2.5 py-2 px-4 rounded-full border text-sm font-medium transition ${
            !draft ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          } ${
            currentStep === 2
              ? 'bg-[#141210] border-[#141210] text-white shadow-xs'
              : 'bg-white border-[#E5E0D2] text-[#6A665C] hover:bg-[#F6F3EA]'
          }`}
        >
          <b
            className={`w-[22px] h-[22px] rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
              currentStep === 2 ? 'bg-[#F5B400] text-[#141210]' : 'bg-[#EFEBDF] text-[#5A564D]'
            }`}
          >
            2
          </b>
          <span>Check your email</span>
        </button>

        <button
          type="button"
          disabled={currentStep !== 3}
          className={`flex items-center gap-2.5 py-2 px-4 rounded-full border text-sm font-medium transition ${
            currentStep !== 3 ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          } ${
            currentStep === 3
              ? 'bg-[#141210] border-[#141210] text-white shadow-xs'
              : 'bg-white border-[#E5E0D2] text-[#6A665C]'
          }`}
        >
          <b
            className={`w-[22px] h-[22px] rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
              currentStep === 3 ? 'bg-[#F5B400] text-[#141210]' : 'bg-[#EFEBDF] text-[#5A564D]'
            }`}
          >
            3
          </b>
          <span>Send</span>
        </button>
      </div>

      {/* Error or Alert banner */}
      {errorMsg && (
        <div className="mb-5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3.5 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">{errorMsg}</div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Success banner */}
      {successMsg && (
        <div className="mb-5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3.5 text-sm flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">{successMsg}</div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-600 hover:text-emerald-800 cursor-pointer text-xs font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* STEP 1: PASTE THE POST                                         */}
      {/* ============================================================== */}
      {currentStep === 1 && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Sub-tabs: One recruiter vs Many at once */}
          <div className="border-b border-[#ECE8DE] flex gap-6">
            <button
              type="button"
              onClick={() => setOutreachMode('single')}
              className={`pb-2.5 pt-1 text-sm font-medium border-b-2 transition cursor-pointer ${
                outreachMode === 'single'
                  ? 'border-[#F5B400] text-[#141210] font-semibold'
                  : 'border-transparent text-[#6A665C] hover:text-[#141210]'
              }`}
            >
              One recruiter
            </button>
            <button
              type="button"
              onClick={() => setOutreachMode('batch')}
              className={`pb-2.5 pt-1 text-sm font-medium border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                outreachMode === 'batch'
                  ? 'border-[#F5B400] text-[#141210] font-semibold'
                  : 'border-transparent text-[#6A665C] hover:text-[#141210]'
              }`}
            >
              <span>Many at once (LinkedIn list)</span>
              {batchQueue.length > 0 && (
                <span className="text-[11px] bg-amber-100 text-amber-900 font-bold px-1.5 py-0.2 rounded-full">
                  {batchQueue.length}
                </span>
              )}
            </button>
          </div>

          {outreachMode === 'single' ? (
            <>
              {/* Dropzone Card */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className="border-2 border-dashed border-zinc-300 bg-[#FAFAFA] rounded-2xl min-h-[210px] p-5 flex flex-col items-center justify-center text-center gap-3 relative transition hover:border-zinc-400"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                />

                {previewUrl ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative group">
                      <img
                        src={previewUrl}
                        alt="Pasted job screenshot"
                        className="max-h-48 max-w-full rounded-xl object-contain border border-[#E5E0D2] shadow-sm bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setPreviewUrl(null);
                        }}
                        className="absolute -top-2 -right-2 bg-[#141210] text-white p-1 rounded-full shadow-md hover:bg-rose-600 transition cursor-pointer"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs text-[#6A665C] font-medium">
                      Screenshot ready · {selectedFile?.name || 'pasted image'}
                    </div>
                  </div>
                ) : inputType === 'text' && pastedText ? (
                  <div className="w-full max-w-2xl flex flex-col items-stretch gap-2 text-left">
                    <div className="flex items-center justify-between text-xs text-[#6A665C]">
                      <span className="font-semibold text-[#141210]">Text of the recruiter post</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPastedText('');
                          setInputType('screenshot');
                        }}
                        className="text-[#6A665C] hover:text-rose-600 cursor-pointer font-medium"
                      >
                        Clear text
                      </button>
                    </div>
                    <textarea
                      value={pastedText}
                      onChange={(e) => setPastedText(e.target.value)}
                      rows={6}
                      placeholder="Paste post text here..."
                      className="w-full p-3.5 text-sm rounded-xl border border-[#DDD8CA] bg-white focus:outline-none focus:ring-2 focus:ring-[#141210] text-[#141210] placeholder:text-stone-400 font-sans leading-relaxed"
                    />
                  </div>
                ) : (
                  <>
                    <svg
                      width="36"
                      height="36"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#141210"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="6" y="4" width="12" height="17" rx="2" />
                      <path d="M9 4V3h6v1M9 11h6M9 15h4" />
                    </svg>

                    <div className="text-lg font-semibold tracking-tight text-[#141210]">
                      Paste a screenshot or the text of the post
                    </div>

                    <div className="text-sm text-[#6A665C]">
                      Press{' '}
                      <kbd className="font-semibold text-xs bg-white border border-[#DDD8CA] border-b-2 rounded px-1.5 py-0.5 text-[#141210]">
                        Ctrl
                      </kbd>{' '}
                      +{' '}
                      <kbd className="font-semibold text-xs bg-white border border-[#DDD8CA] border-b-2 rounded px-1.5 py-0.5 text-[#141210]">
                        V
                      </kbd>{' '}
                      &nbsp;or&nbsp;{' '}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-[#141210] font-semibold underline underline-offset-2 hover:text-amber-800 cursor-pointer bg-transparent border-0 p-0"
                      >
                        upload an image
                      </button>
                      &nbsp;or&nbsp;{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setInputType('text');
                          setPastedText(' ');
                        }}
                        className="text-[#141210] font-semibold underline underline-offset-2 hover:text-amber-800 cursor-pointer bg-transparent border-0 p-0"
                      >
                        paste text
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Style Chips & Primary Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm text-[#6A665C] mr-1 font-medium">Style</span>
                  {PITCH_STYLE_OPTIONS.map((styleOpt) => {
                    const isSelected = pitchStyle === styleOpt.id;
                    return (
                      <button
                        key={styleOpt.id}
                        type="button"
                        onClick={() => setPitchStyle(styleOpt.id)}
                        className={`h-[34px] px-3.5 rounded-full border text-xs sm:text-[13px] font-medium transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#141210] border-[#141210] text-white font-semibold'
                            : 'bg-white border-[#E5E0D2] text-[#5A564D] hover:bg-[#F6F3EA]'
                        }`}
                      >
                        {styleOpt.shortLabel}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleOpenCustomizer}
                    className="text-xs sm:text-[13px] text-[#141210] font-medium hover:underline ml-1 cursor-pointer bg-transparent border-0"
                  >
                    Teach it your style {customInstructions.trim() ? '(configured)' : ''}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleExtractAndDraft()}
                  disabled={isExtracting || (!selectedFile && !pastedText.trim())}
                  className={`h-[46px] px-7 rounded-xl font-semibold text-sm sm:text-[15px] transition flex items-center justify-center gap-2 cursor-pointer shadow-xs whitespace-nowrap shrink-0 ${
                    isExtracting || (!selectedFile && !pastedText.trim())
                      ? 'bg-amber-300 text-[#141210]/50 cursor-not-allowed'
                      : 'bg-[#F5B400] hover:bg-[#E5A700] text-[#141210]'
                  }`}
                >
                  {isExtracting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-[#141210]" />
                      <span>{extractStep}</span>
                    </>
                  ) : (
                    <span>Write my email</span>
                  )}
                </button>
              </div>

              {/* Notice Banner: No Resume */}
              {!profile?.hasResume && (
                <div className="mt-4 bg-[#FFF8E1] border border-[#F3E2A6] rounded-xl p-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-sm">
                    <b className="font-semibold text-[#141210]">No resume yet.</b>{' '}
                    <span className="text-[#6A665C]">
                      Your emails will sound generic until it mentions your real projects.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateToSettings}
                    className="h-9 px-4 rounded-lg bg-[#141210] border border-[#141210] text-white font-semibold text-xs sm:text-sm hover:bg-stone-800 transition cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    Add resume
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Many at once (LinkedIn / Spreadsheet list) */
            <div className="space-y-4">
              <div className="border border-[#ECE8DE] bg-white rounded-2xl p-5 shadow-xs space-y-4">
                <div className="space-y-1">
                  <div className="font-semibold text-base text-[#141210]">
                    Batch Scanner for LinkedIn Posts &amp; Spreadsheets
                  </div>
                  <div className="text-xs text-[#6A665C]">
                    Paste multiple recruiter posts, spreadsheet rows, or LinkedIn hiring posts. AutoReach will extract each company and queue personalized emails.
                  </div>
                </div>

                <textarea
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  rows={6}
                  placeholder={`Paste list of hiring posts or company names:\n\n1. Google - University Programs: Software Engineering Intern 2026/2027\n2. Stripe - Early Career: Backend Engineering Intern\n3. Razorpay - Tech Intern 2026`}
                  className="w-full p-3.5 text-sm rounded-xl border border-[#DDD8CA] bg-[#FBFAF7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#141210] text-[#141210] font-sans"
                />

                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#6A665C] font-medium">Style:</span>
                    {PITCH_STYLE_OPTIONS.map((styleOpt) => (
                      <button
                        key={styleOpt.id}
                        type="button"
                        onClick={() => setPitchStyle(styleOpt.id)}
                        className={`h-7 px-3 rounded-full border text-xs font-medium transition cursor-pointer ${
                          pitchStyle === styleOpt.id
                            ? 'bg-[#141210] border-[#141210] text-white'
                            : 'bg-white border-[#E5E0D2] text-[#5A564D]'
                        }`}
                      >
                        {styleOpt.shortLabel}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExtractAndDraft()}
                    disabled={isExtracting || !pastedText.trim()}
                    className={`h-10 px-5 rounded-xl font-semibold text-sm transition flex items-center gap-2 cursor-pointer ${
                      isExtracting || !pastedText.trim()
                        ? 'bg-amber-300 text-[#141210]/50 cursor-not-allowed'
                        : 'bg-[#F5B400] hover:bg-[#E5A700] text-[#141210]'
                    }`}
                  >
                    {isExtracting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Scanning list...</span>
                      </>
                    ) : (
                      <span>Scan list &amp; queue emails</span>
                    )}
                  </button>
                </div>
              </div>

              {/* Batch Queue Table */}
              {batchQueue.length > 0 && (
                <div className="border border-[#ECE8DE] bg-white rounded-2xl overflow-hidden shadow-xs space-y-0">
                  <div className="p-4 bg-[#FBFAF7] border-b border-[#ECE8DE] flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <div className="font-semibold text-sm text-[#141210]">
                        Queued Recruiter Emails ({batchQueue.length})
                      </div>
                      <div className="text-xs text-[#6A665C]">{batchConfidenceNotes}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={startSafeBatchDispatch}
                        disabled={isBatchRunning}
                        className={`h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                          isBatchRunning
                            ? 'bg-amber-100 text-amber-900 cursor-not-allowed'
                            : 'bg-[#141210] text-white hover:bg-stone-800'
                        }`}
                      >
                        {isBatchRunning ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Dispatching batch...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Start Safe Batch Dispatch</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBatchQueue([])}
                        className="h-9 px-3 rounded-xl border border-[#DDD8CA] text-xs font-medium text-[#6A665C] hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        Clear queue
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#ECE8DE]">
                    {batchQueue.map((item) => (
                      <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                        <div className="space-y-0.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#141210]">{item.companyName}</span>
                            <span className="text-xs text-[#6A665C]">· {item.role}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                item.status === 'SENT'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : item.status === 'SENDING'
                                  ? 'bg-amber-100 text-amber-900 animate-pulse'
                                  : item.status === 'FAILED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-stone-100 text-stone-700'
                              }`}
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#6A665C]">
                            <span>To:</span>
                            <input
                              type="email"
                              value={item.recipientEmail}
                              onChange={(e) =>
                                handleUpdateBatchItem(item.id, { recipientEmail: e.target.value })
                              }
                              placeholder="recruiter@company.com"
                              className="px-2 py-0.5 rounded border border-[#DDD8CA] bg-white text-xs text-[#141210] w-64 focus:outline-none focus:ring-1 focus:ring-[#141210]"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedItemId(expandedItemId === item.id ? null : item.id)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#DDD8CA] text-xs font-medium text-[#5A564D] hover:bg-[#F6F3EA] cursor-pointer"
                          >
                            {expandedItemId === item.id ? 'Hide email' : 'Preview'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendSingleBatchItem(item)}
                            disabled={item.status === 'SENDING' || item.status === 'SENT'}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                              item.status === 'SENT'
                                ? 'bg-emerald-50 text-emerald-700 cursor-not-allowed'
                                : 'bg-[#F5B400] hover:bg-[#E5A700] text-[#141210]'
                            }`}
                          >
                            {item.status === 'SENT' ? 'Sent' : 'Send'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBatchItem(item.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {expandedItemId === item.id && (
                          <div className="w-full mt-2 p-3 bg-[#FBFAF7] rounded-xl border border-[#ECE8DE] text-xs space-y-1.5">
                            <div>
                              <b className="text-[#141210]">Subject:</b> {item.emailSubject}
                            </div>
                            <div className="whitespace-pre-line text-[#5A564D]">{item.emailBody}</div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* STEP 2: CHECK YOUR EMAIL (2-COLUMN CLAUDE MOCK LAYOUT)         */}
      {/* ============================================================== */}
      {currentStep === 2 && draft && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-5 items-start">
            {/* Left Column: Found in the post */}
            <div className="bg-white border border-[#ECE8DE] rounded-2xl p-5 shadow-xs space-y-3">
              <div className="font-semibold text-sm text-[#141210] mb-3 pb-2 border-b border-[#F1EEE5]">
                Found in the post
              </div>

              <div>
                <div className="text-xs text-[#6A665C]">Company</div>
                <div className="font-semibold text-[#141210] mt-0.5 text-sm">{draft.companyName}</div>
              </div>

              <div>
                <div className="text-xs text-[#6A665C]">Role</div>
                <div className="font-semibold text-[#141210] mt-0.5 text-sm">{draft.role}</div>
              </div>

              <div>
                <div className="text-xs text-[#6A665C]">Send to</div>
                <div className="font-semibold text-[#141210] mt-0.5 text-sm">
                  {draft.recipientName || 'Recruiting Team'}
                </div>
              </div>

              <div>
                <div className="text-xs text-[#6A665C]">Closes</div>
                <div className="text-rose-600 font-semibold mt-0.5 text-sm">Closing soon</div>
              </div>

              {/* Resume attachment toggle */}
              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#141210] font-medium">
                  <input
                    type="checkbox"
                    checked={attachResume}
                    onChange={(e) => setAttachResume(e.target.checked)}
                    className="rounded border-[#DDD8CA] text-amber-500 focus:ring-amber-500"
                  />
                  <span>Attach resume (PDF)</span>
                </label>
              </div>

              <div className="mt-4 pt-3.5 border-t border-[#F1EEE5] text-xs text-[#6A665C]">
                <span>Style: {activeStyleOption.label} &nbsp;·&nbsp; </span>
                <button
                  type="button"
                  onClick={() => {
                    const nextStyle: PitchStyle =
                      pitchStyle === 'five-line-founder'
                        ? 'short-casual'
                        : pitchStyle === 'short-casual'
                        ? 'proof-of-work'
                        : 'five-line-founder';
                    handleRegenerateWithStyle(nextStyle);
                  }}
                  className="text-[#141210] font-semibold hover:underline cursor-pointer bg-transparent border-0 p-0"
                >
                  Change
                </button>
              </div>

              {draft.matchedProjects && draft.matchedProjects.length > 0 && (
                <div className="pt-2 text-xs text-[#6A665C]">
                  <div className="text-[11px] font-semibold text-[#141210] mb-1">
                    Projects referenced:
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {draft.matchedProjects.map((p, i) => (
                      <span
                        key={i}
                        className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded text-[11px]"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Clean Email Composer */}
            <div className="bg-white border border-[#ECE8DE] rounded-2xl overflow-hidden shadow-xs">
              {/* To Row */}
              <div className="py-3 px-5 border-b border-[#F1EEE5] flex items-center gap-3">
                <span className="text-[#6A665C] w-14 text-sm font-medium">To</span>
                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <input
                    type="email"
                    value={draft.recipientEmail}
                    onChange={(e) => setDraft({ ...draft, recipientEmail: e.target.value })}
                    placeholder="e.g. recruiter@google.com or careers@startup.com"
                    className="w-full text-sm font-medium text-[#141210] focus:outline-none placeholder:text-stone-400 bg-transparent"
                  />
                </div>
              </div>

              {/* Subject Row */}
              <div className="py-3 px-5 border-b border-[#F1EEE5] flex items-center gap-3">
                <span className="text-[#6A665C] w-14 text-sm font-medium">Subject</span>
                <input
                  type="text"
                  value={draft.emailSubject}
                  onChange={(e) => setDraft({ ...draft, emailSubject: e.target.value })}
                  placeholder="Subject line..."
                  className="w-full text-sm font-semibold text-[#141210] focus:outline-none placeholder:text-stone-400 bg-transparent"
                />
              </div>

              {/* Email Body */}
              <div className="p-5">
                <textarea
                  value={draft.emailBody}
                  onChange={(e) => setDraft({ ...draft, emailBody: e.target.value })}
                  rows={9}
                  className="w-full text-[15px] leading-relaxed text-[#141210] focus:outline-none resize-y font-sans bg-transparent"
                />
              </div>

              {/* Footer Actions */}
              <div className="py-3.5 px-5 border-t border-[#F1EEE5] bg-[#FBFAF7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleSendSingleEmail}
                    disabled={isSending}
                    className="h-[46px] px-7 rounded-xl bg-[#F5B400] hover:bg-[#E5A700] text-[#141210] font-semibold text-sm sm:text-[15px] transition flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {isSending ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-[#141210]" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 text-[#141210]" />
                        <span>Send email</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyPitch}
                    className="h-[46px] px-5 rounded-xl border border-[#DDD8CA] bg-white hover:bg-[#F6F3EA] text-[#141210] font-semibold text-sm transition flex items-center gap-2 cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#5A564D]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>

                  {/* Open in native Gmail web tab */}
                  <button
                    type="button"
                    onClick={handleOpenInGmailWeb}
                    className="h-[46px] px-4 rounded-xl border border-[#DDD8CA] bg-white hover:bg-[#F6F3EA] text-[#5A564D] hover:text-[#141210] font-medium text-xs sm:text-sm transition flex items-center gap-1.5 cursor-pointer"
                    title="Open in Gmail compose window"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Gmail</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleExtractAndDraft()}
                  className="text-xs sm:text-[13px] text-[#6A665C] hover:text-[#141210] font-medium hover:underline cursor-pointer bg-transparent border-0 self-start sm:self-auto"
                >
                  Write a different version
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs text-[#6A665C] mt-2">
            Edit anything above before sending. You can click on recipient, subject, or message text to customize.
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* STEP 3: SEND CONFIRMATION / SUCCESS                            */}
      {/* ============================================================== */}
      {currentStep === 3 && (
        <div className="bg-white border border-[#ECE8DE] rounded-2xl p-8 sm:p-12 text-center max-w-lg mx-auto shadow-xs space-y-4 animate-in fade-in duration-200">
          <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center mx-auto text-emerald-600">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-[#141210]">Email sent!</h2>
            <p className="text-sm text-[#6A665C]">
              Your outreach email was dispatched to <b className="text-[#141210]">{lastSentRecipient}</b> and logged into your Applications tracker.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleResetForNewEmail}
              className="h-11 px-6 rounded-xl bg-[#F5B400] hover:bg-[#E5A700] text-[#141210] font-semibold text-sm transition cursor-pointer shadow-xs w-full sm:w-auto"
            >
              Write another email
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="h-11 px-5 rounded-xl border border-[#DDD8CA] bg-white hover:bg-[#F6F3EA] text-[#5A564D] font-medium text-sm transition cursor-pointer w-full sm:w-auto"
            >
              Back to email
            </button>
          </div>
        </div>
      )}

      {/* Teach it your style Modal */}
      {showCustomizer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#ECE8DE] shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-[#141210]">Teach it your style</h3>
              <button
                type="button"
                onClick={() => setShowCustomizer(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#6A665C]">
              Add instructions about your background, voice, or specific projects you want emphasized in every generated outreach email.
            </p>

            <textarea
              value={tempInstructions}
              onChange={(e) => setTempInstructions(e.target.value)}
              rows={5}
              placeholder="e.g. Always mention my experience building backend APIs in Go. Keep it friendly and concise. Mention I am available immediately for full-time internships."
              className="w-full p-3 text-sm rounded-xl border border-[#DDD8CA] focus:outline-none focus:ring-2 focus:ring-[#141210] text-[#141210]"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCustomizer(false)}
                className="h-9 px-4 rounded-lg text-xs font-medium text-[#6A665C] hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveCustomizer}
                className="h-9 px-5 rounded-lg bg-[#141210] text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer shadow-xs"
              >
                Save style
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
