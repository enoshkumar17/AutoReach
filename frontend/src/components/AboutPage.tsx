import React, { useEffect, useState } from 'react';
import type { TabType } from './Navbar';
import type { CommunityMetrics } from '../types';
import { apiGetCommunityMetrics } from '../api';
import {
  Mail,
  ShieldCheck,
  Bell,
  Compass,
  Clock,
  CheckCircle2,
  ArrowRight,
  Lock,
  Sparkles,
  Users,
  MousePointerClick,
  Star,
} from 'lucide-react';

interface AboutPageProps {
  onNavigate: (tab: TabType) => void;
  onOpenNotifications?: () => void;
}

const FEATURE_PAGES: Array<{
  title: string;
  tab: TabType;
  aim: string;
  target: string;
  details: string;
}> = [
  {
    title: 'Home',
    tab: 'home',
    aim: 'Show what needs action today in under two minutes.',
    target: 'Daily prioritization for active student applicants.',
    details:
      'Surfaces openings closing within 18–48 hours sorted by your graduation batch, live open counts across every section, and your daily outreach quota.',
  },
  {
    title: 'Outreach & Apps',
    tab: 'outreach',
    aim: 'Turn a recruiter post into a sent email and track the thread on one page.',
    target: 'Direct off-campus referrals, founder pitches, and follow-ups.',
    details:
      'Paste a LinkedIn screenshot or text, generate an editable draft grounded in your resume, send from Gmail (or copy/open in Gmail web), and manage replies and follow-ups below.',
  },
  {
    title: 'Openings',
    tab: 'live',
    aim: 'Give direct official portal links for roles that are actually open now.',
    target: '2025–2028 interns and entry-level engineering/product roles.',
    details:
      'Synced from company ATS boards in a split-view layout: filter by discipline, batch, or deadline on the left while reading full role details on the right.',
  },
  {
    title: 'Hiring cycles',
    tab: 'cycles',
    aim: 'Help you prepare early before applications open instead of missing windows.',
    target: 'Planning DSA, projects, and referrals 1–3 months ahead.',
    details:
      'A 12-month timeline built from past years’ hiring patterns plus typical interview rounds, with a reminder that dates shift year-to-year with budgets or freezes.',
  },
  {
    title: 'Hackathons',
    tab: 'hackathons',
    aim: 'Highlight coding challenges that directly lead to interviews or PPIs.',
    target: 'Students using skill-first contests to skip resume queues.',
    details:
      'A clean single-row table showing what you can win, who can join, expected timing, and current status, with full round structures and strategy tips on click.',
  },
  {
    title: 'Programs',
    tab: 'programs',
    aim: 'Collect early internships, scholarships, fellowships, and open-source tracks.',
    target: '1st, 2nd, and pre-final year students building early momentum.',
    details:
      'Covers paid summer tracks (STEP, STAR, WoW), open-source cohorts (GSoC, LFX, Outreachy), scholarships, and campus leadership roles with eligibility steps.',
  },
  {
    title: 'WhatsApp updates',
    tab: 'whatsapp',
    aim: 'Unify curated Indian tech WhatsApp channels and community hiring drops in one place.',
    target: 'Students following creator job channels without missing links in chat scroll.',
    details:
      'Auto-syncs public companion feeds with batch/role extraction, tracks official WhatsApp channels, and parses forwarded updates cleanly.',
  },
  {
    title: 'Reviews',
    tab: 'reviews',
    aim: 'Let students rate AutoReach and leave honest reviews or feature feedback.',
    target: 'Anyone evaluating AutoReach or sharing how it helped their job search.',
    details:
      'A dedicated feedback space showing verified student star ratings and comments persisted safely in the database.',
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({
  onNavigate,
  onOpenNotifications,
}) => {
  const [metrics, setMetrics] = useState<CommunityMetrics | null>(null);

  useEffect(() => {
    apiGetCommunityMetrics()
      .then((m) => setMetrics(m))
      .catch(() => {});
  }, []);

  return (
    <div className="w-full space-y-6 pb-16 font-sans text-[#18181B] bg-white">
      {/* Page Header — aligned identically to Hiring cycles / Hackathons / Programs */}
      <header className="space-y-2 border-b border-zinc-200 pb-5">
        <h1 className="text-[26px] font-bold tracking-tight text-zinc-950 leading-tight">
          About AutoReach
        </h1>
        <p className="text-[15px] text-zinc-700 leading-relaxed max-w-4xl">
          AutoReach is an off-campus job and internship workspace built for college students. Instead of chasing scattered spreadsheets, expired portal links, and copy-paste cold emails, it puts verified open roles, historical hiring timelines, direct outreach, and email alerts in one calm place.
        </p>
      </header>

      {/* Live Platform Usage & Student Reach */}
      <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white border border-zinc-200 rounded-[14px] p-4">
          <div className="flex items-center justify-between text-zinc-500 text-xs font-medium mb-1">
            <span>Students signed up</span>
            <Users className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-[24px] font-bold tracking-tight text-zinc-950 tabular-nums">
            {metrics ? metrics.uniqueUsers : '—'}
          </div>
          <p className="text-[11.5px] text-zinc-500 mt-0.5">Unique email accounts</p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-[14px] p-4">
          <div className="flex items-center justify-between text-zinc-500 text-xs font-medium mb-1">
            <span>Apply links clicked</span>
            <MousePointerClick className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-[24px] font-bold tracking-tight text-zinc-950 tabular-nums">
            {metrics ? metrics.applyClicks : '—'}
          </div>
          <p className="text-[11.5px] text-zinc-500 mt-0.5">Unique company clicks</p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-[14px] p-4">
          <div className="flex items-center justify-between text-zinc-500 text-xs font-medium mb-1">
            <span>Marked as applied</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-[24px] font-bold tracking-tight text-zinc-950 tabular-nums">
            {metrics ? metrics.markedAppliedCount : '—'}
          </div>
          <p className="text-[11.5px] text-zinc-500 mt-0.5">Tracked submissions</p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-[14px] p-4">
          <div className="flex items-center justify-between text-zinc-500 text-xs font-medium mb-1">
            <span>Recruiters emailed</span>
            <Mail className="w-3.5 h-3.5 text-[#B45309]" />
          </div>
          <div className="text-[24px] font-bold tracking-tight text-zinc-950 tabular-nums">
            {metrics ? metrics.recruiterEmailsSent : '—'}
          </div>
          <p className="text-[11.5px] text-zinc-500 mt-0.5">Cold outreach emails sent</p>
        </div>

        <div
          onClick={() => onNavigate('reviews')}
          className="col-span-2 md:col-span-1 bg-white border border-zinc-200 hover:border-zinc-300 rounded-[14px] p-4 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-zinc-500 text-xs font-medium mb-1">
            <span>Student rating</span>
            <Star className="w-3.5 h-3.5 fill-[#F5B400] text-[#F5B400]" />
          </div>
          <div className="text-[24px] font-bold tracking-tight text-zinc-950 tabular-nums">
            {metrics && metrics.totalReviews > 0 ? `${metrics.averageRating.toFixed(1)}★` : 'Rate us'}
          </div>
          <p className="text-[11.5px] text-zinc-600 mt-0.5 font-medium">
            {metrics ? `${metrics.totalReviews} reviews · Open Reviews →` : 'Open Reviews →'}
          </p>
        </div>
      </section>

      {/* Aim + Who It Is For */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[15px] font-bold text-zinc-950">
            <Compass className="w-4 h-4 text-[#D97706]" />
            <h2>Why AutoReach exists (Our aim)</h2>
          </div>
          <p className="text-[14px] text-zinc-800 leading-relaxed">
            Most strong students miss internships not because they lack ability, but because off-campus timelines are fragmented. Roles open quietly and close in 48 hours, campus portals only cover part of the market, and generic mass emails get ignored. AutoReach&apos;s aim is simple: show what is genuinely open, help you plan ahead, and let you send thoughtful cold emails backed by your real projects.
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-[15px] font-bold text-zinc-950">
            <Sparkles className="w-4 h-4 text-[#D97706]" />
            <h2>Who this is built for</h2>
          </div>
          <ul className="text-[14px] text-zinc-800 leading-relaxed space-y-1.5">
            <li>
              <strong className="text-zinc-950 font-semibold">1st &amp; 2nd year students:</strong>{' '}
              Discover early fellowships, GSoC/LFX open source, and mentorship programs before placements start.
            </li>
            <li>
              <strong className="text-zinc-950 font-semibold">Pre-final &amp; final year students:</strong>{' '}
              Catch summer internship &amp; FTE ATS openings early, prep via hackathons/PPIs, and reach hiring teams directly.
            </li>
            <li>
              <strong className="text-zinc-950 font-semibold">Off-campus builders &amp; freshers:</strong>{' '}
              Track referrals, startup founder pitches, and follow-up threads without losing context.
            </li>
          </ul>
        </div>
      </section>

      {/* Every Page: Aim & Target */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-[18px] font-bold tracking-tight text-zinc-950">
            Every section — what it aims to do &amp; what it targets
          </h2>
          <p className="text-[13.5px] text-zinc-600 mt-0.5">
            Each tab in the sidebar solves one concrete part of the job search without clutter.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURE_PAGES.map((item) => (
            <div
              key={item.tab}
              className="bg-white border border-zinc-200 rounded-[14px] p-5 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15.5px] font-bold text-zinc-950">{item.title}</h3>
                <button
                  onClick={() => onNavigate(item.tab)}
                  className="text-xs font-semibold text-zinc-800 hover:text-zinc-950 inline-flex items-center gap-1 cursor-pointer px-2.5 py-1 rounded-md border border-zinc-200 hover:bg-zinc-50 transition"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <p className="text-[13.5px] text-zinc-900 font-medium leading-snug">
                {item.aim}
              </p>

              <div className="text-[13px] bg-[#FFFBEB] border border-[#F3E2A6] rounded-lg px-3 py-2 text-zinc-900">
                <strong className="font-semibold text-zinc-950">Target:</strong> {item.target}
              </div>

              <p className="text-[13.5px] text-zinc-700 leading-relaxed">{item.details}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Is Used in Real Life */}
      <section className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#D97706]" />
          <h2 className="text-[17px] font-bold tracking-tight text-zinc-950">
            How a student uses AutoReach in real life
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              step: '1. Set profile once',
              text: 'Add your graduation batch, target roles, and upload your resume in Profile so drafts reference your actual projects and alerts match your year.',
            },
            {
              step: '2. Morning 2-min scan',
              text: 'Open Home or check your Morning Digest email to see which roles close in 18–48 hours and apply directly on the official ATS portal.',
            },
            {
              step: '3. Turn posts into emails',
              text: 'When a founder or recruiter posts an opening on LinkedIn, paste the screenshot or text into Outreach & Apps, edit as needed, and send from Gmail.',
            },
            {
              step: '4. Follow up after 5 days',
              text: 'Check replies and send a short threaded follow-up directly beneath Outreach & Apps, while using Hiring cycles & Hackathons to prepare early.',
            },
          ].map((item) => (
            <div key={item.step} className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-[14px] font-bold text-zinc-950">{item.step}</div>
              <p className="text-[13.5px] text-zinc-700 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How We Make Sure You Don't Miss Opportunities (Mailing & Alerts) */}
      <section className="bg-[#FFFBEB] border border-[#F3E2A6] rounded-[14px] p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-[#B45309] shrink-0" />
            <h2 className="text-[17px] font-bold tracking-tight text-zinc-950">
              How we make sure you don&apos;t miss opportunities (Mailing &amp; Alerts)
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenNotifications && (
              <button
                onClick={onOpenNotifications}
                className="h-9 px-3.5 rounded-lg bg-[#18181B] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Open Alerts &amp; Digest</span>
              </button>
            )}
            <button
              onClick={() => onNavigate('settings')}
              className="h-9 px-3.5 rounded-lg bg-white hover:bg-zinc-50 border border-zinc-300 text-zinc-900 text-xs font-semibold cursor-pointer"
            >
              Email Settings
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-[13.5px] text-zinc-800 leading-relaxed">
          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950 text-[14px]">1. Batch-matched Email Alerts</div>
            <p className="text-zinc-800">
              Whenever tracked ATS boards post fresh roles, AutoReach scores listings against your graduation batch and target roles, deduplicates links so you never get repeat emails, and sends instant alerts to your inbox.
            </p>
          </div>

          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950 text-[14px]">2. Morning Digest &amp; 48h Urgency</div>
            <p className="text-zinc-800">
              Trigger a Morning Digest summary from Alerts anytime, and openings closing within 18–48 hours are automatically pinned at the top of Home and Openings so deadlines don&apos;t slip past.
            </p>
          </div>

          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950 text-[14px]">3. 5-Day Follow-Up Reminders</div>
            <p className="text-zinc-800">
              Sent cold emails don&apos;t get forgotten in a sent folder: AutoReach checks for replies on demand and flags unanswered threads as Follow-Up Due so you can send a polite bump inside the same Gmail thread.
            </p>
          </div>
        </div>
      </section>

      {/* Can AutoReach Be Trusted? */}
      <section className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <h2 className="text-[17px] font-bold tracking-tight text-zinc-950">
            Can AutoReach be trusted? How your data &amp; email are handled
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px] text-zinc-800 leading-relaxed">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-950 block font-semibold">You control every single email</strong>
              AutoReach never sends emails without you clicking send. Every draft is 100% editable, and if you prefer not to connect a Google App Password in Settings, you can still generate drafts and click Copy or Open in Gmail directly.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-950 block font-semibold">Built-in 20/day anti-spam protection</strong>
              Direct sending uses a conservative 20-email daily limit and delays between batch sends so your personal Gmail reputation stays healthy and messages land in inboxes, not spam.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-950 block font-semibold">Honest dates &amp; real projects only</strong>
              Historical hiring cycles are clearly labeled as past-year estimates (never guarantees), and AI email drafts only cite projects, skills, and links from the resume and profile you provide.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-950 block font-semibold">Full export &amp; no forced lock-in</strong>
              Browse Openings, Hiring cycles, Hackathons, and Programs openly without signing up, and export your entire outreach log as CSV or JSON anytime.
            </div>
          </div>
        </div>
      </section>

      {/* Suggestions, Errors & Reviews Contact Card */}
      <section className="bg-white border border-zinc-200 rounded-[14px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-zinc-700" />
            <h2 className="text-[16px] font-bold tracking-tight text-zinc-950">
              Suggestions, bugs, or feedback?
            </h2>
          </div>
          <p className="text-[13.5px] text-zinc-700">
            Found an inaccurate listing batch, UI bug, or feature suggestion? Reach me directly at{' '}
            <a
              href="mailto:kumarpotli1983@gmail.com"
              className="font-semibold text-zinc-950 underline underline-offset-2 hover:text-[#B45309]"
            >
              kumarpotli1983@gmail.com
            </a>
            , or leave a public star rating and comment on the Reviews page.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="mailto:kumarpotli1983@gmail.com?subject=AutoReach%20Feedback%20%2F%20Bug%20Report"
            className="h-9 px-3.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email feedback</span>
          </a>
          <button
            onClick={() => onNavigate('reviews')}
            className="h-9 px-3.5 rounded-lg bg-[#141210] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 fill-[#F5B400] text-[#F5B400]" />
            <span>Write a review</span>
          </button>
        </div>
      </section>
    </div>
  );
};
