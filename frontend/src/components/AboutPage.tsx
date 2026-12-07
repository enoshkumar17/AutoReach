import React from 'react';
import type { TabType } from './Navbar';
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
      'Surfaces openings closing within 18–48 hours sorted by your graduation batch, live open counts across every section, and a quick summary of your daily outreach quota.',
  },
  {
    title: 'Outreach & Applications',
    tab: 'outreach',
    aim: 'Turn a recruiter post into a sent email and keep the entire thread tracked on one page.',
    target: 'Direct off-campus referrals, founder pitches, and reply follow-ups.',
    details:
      'Paste a LinkedIn screenshot or text (for one recruiter or a small batch), generate a concise editable draft grounded in your resume, send through Gmail (or copy/open in Gmail web), and manage replies, status updates, 5-day follow-up bumps, and CSV/JSON exports right below.',
  },
  {
    title: 'Openings',
    tab: 'live',
    aim: 'Give direct official portal links for roles that are actually open now.',
    target: '2025–2028 interns and entry-level engineering/product/quant applicants.',
    details:
      'Synced from company ATS boards in a split-view layout: browse and filter by discipline, batch, or deadline on the left while reading eligibility and recruiter preview details on the right without losing your scroll position.',
  },
  {
    title: 'Hiring cycles',
    tab: 'cycles',
    aim: 'Help you start preparing before applications open instead of finding out after they close.',
    target: 'Planning DSA, projects, and referrals 1–3 months ahead.',
    details:
      'A 12-month timeline built from previous years’ hiring patterns plus typical interview rounds. Includes a clear reminder that actual months vary year-to-year based on new project needs, budgets, freezes, or layoffs.',
  },
  {
    title: 'Hackathons',
    tab: 'hackathons',
    aim: 'Highlight coding challenges that directly lead to interviews or PPIs.',
    target: 'Students using skill-first contests to bypass resume queues.',
    details:
      'Presents each company hackathon in a clean single-row table showing what you can win, who can join, expected timing, and current status, with full round structures and strategy tips on click.',
  },
  {
    title: 'Programs',
    tab: 'programs',
    aim: 'Collect early internships, diversity fellowships, scholarships, and open-source tracks.',
    target: '1st, 2nd, and pre-final year students building momentum early.',
    details:
      'Covers paid summer tracks (STEP, STAR, WoW), open-source cohorts (GSoC, LFX, Outreachy), scholarships, and campus leadership roles with eligibility and selection steps.',
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({
  onNavigate,
  onOpenNotifications,
}) => {
  return (
    <div className="max-w-[1060px] mx-auto space-y-8 pb-20 font-sans text-[#18181B] bg-white">
      {/* Page Header */}
      <header className="space-y-3 border-b border-zinc-200 pb-6">
        <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-zinc-900 leading-tight">
          About AutoReach
        </h1>
        <p className="text-[15px] sm:text-base text-zinc-600 max-w-3xl leading-relaxed">
          AutoReach is a straightforward off-campus job and internship workspace built for students. Instead of chasing scattered spreadsheets, expired portal links, and copy-paste cold emails, it puts verified open roles, historical hiring timelines, direct outreach, and email alerts in one calm place.
        </p>
      </header>

      {/* Aim + Who It Is For */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-zinc-200 rounded-[14px] p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Compass className="w-4 h-4 text-[#D97706]" />
            <h2>Why AutoReach exists (Our aim)</h2>
          </div>
          <p className="text-[13.5px] text-zinc-600 leading-relaxed">
            Most strong students miss internships not because they lack ability, but because off-campus timelines are fragmented. Roles open quietly and close in 48 hours, campus portals only cover part of the market, and generic mass emails get ignored. AutoReach’s aim is simple: show you what is genuinely open, help you plan ahead, and let you send thoughtful, human cold emails backed by your real projects.
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-[14px] p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Sparkles className="w-4 h-4 text-[#D97706]" />
            <h2>Who this is built for</h2>
          </div>
          <ul className="text-[13.5px] text-zinc-600 leading-relaxed space-y-1.5">
            <li>
              <strong className="text-zinc-900 font-semibold">1st &amp; 2nd year students:</strong>{' '}
              Discover early fellowships, GSoC/LFX open source, and mentorship programs before placements start.
            </li>
            <li>
              <strong className="text-zinc-900 font-semibold">Pre-final &amp; final year students:</strong>{' '}
              Catch summer internship &amp; FTE ATS openings early, prepare via hackathons/PPIs, and reach hiring managers directly.
            </li>
            <li>
              <strong className="text-zinc-900 font-semibold">Off-campus builders &amp; freshers:</strong>{' '}
              Track referrals, startup founder pitches, and follow-up threads without losing context.
            </li>
          </ul>
        </div>
      </section>

      {/* Every Page: Aim & Target */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-zinc-900">
            Every section — what it aims to do &amp; what it targets
          </h2>
          <p className="text-sm text-zinc-500 mt-0.5">
            Each tab in the sidebar solves one concrete part of the job search without clutter.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FEATURE_PAGES.map((item) => (
            <div
              key={item.tab}
              className="bg-white border border-zinc-200 rounded-[14px] p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-zinc-900">{item.title}</h3>
                  <button
                    onClick={() => onNavigate(item.tab)}
                    className="text-xs font-semibold text-zinc-700 hover:text-zinc-950 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-[13px] text-zinc-800 font-medium leading-snug">
                  {item.aim}
                </p>

                <div className="text-[12.5px] bg-[#FFFBEB] border border-[#F3E2A6] rounded-lg px-3 py-2 text-zinc-800">
                  <strong className="font-semibold text-zinc-950">Target:</strong> {item.target}
                </div>

                <p className="text-[13px] text-zinc-600 leading-relaxed">{item.details}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Is Used in Real Life */}
      <section className="bg-white border border-zinc-200 rounded-[14px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#D97706]" />
          <h2 className="text-lg font-bold tracking-tight text-zinc-900">
            How a student uses AutoReach in real life
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
              text: 'When a founder or recruiter posts an opening on LinkedIn, paste the screenshot or text into Outreach & Applications, review every line, and send from Gmail.',
            },
            {
              step: '4. Follow up after 5 days',
              text: 'Sync replies and send a short threaded follow-up directly beneath Outreach & Applications, while checking Hiring cycles & Hackathons for next month.',
            },
          ].map((item) => (
            <div key={item.step} className="p-4 rounded-xl border border-zinc-200 bg-white space-y-1.5">
              <div className="text-sm font-bold text-zinc-900">{item.step}</div>
              <p className="text-[13px] text-zinc-600 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How We Make Sure You Don't Miss Opportunities (Mailing & Alerts) */}
      <section className="bg-[#FFFBEB] border border-[#F3E2A6] rounded-[14px] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[#B45309]" />
            <h2 className="text-lg font-bold tracking-tight text-zinc-950">
              How we make sure you don’t miss opportunities (Mailing &amp; Alerts)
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[13px] text-zinc-800 leading-relaxed">
          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950">1. Batch-matched Email Alerts</div>
            <p className="text-zinc-700">
              Whenever tracked ATS boards post fresh roles, AutoReach scores listings against your graduation batch and target roles, deduplicates links so you never get repeat emails, and sends instant alerts to your inbox.
            </p>
          </div>

          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950">2. Morning Placement Digest &amp; 48h Urgency</div>
            <p className="text-zinc-700">
              You can trigger a Morning Digest summary from the Alerts drawer anytime, and roles closing within 18–48 hours are automatically pinned at the top of Home and Openings so deadlines don’t slip past.
            </p>
          </div>

          <div className="bg-white border border-[#F3E2A6] rounded-xl p-4 space-y-1.5">
            <div className="font-bold text-zinc-950">3. 5-Day Follow-Up Reminders</div>
            <p className="text-zinc-700">
              Sent cold emails don’t get forgotten in a sent folder: AutoReach checks for replies on demand and flags unanswered threads as Follow-Up Due so you can send a polite bump inside the same Gmail thread.
            </p>
          </div>
        </div>
      </section>

      {/* Can AutoReach Be Trusted? */}
      <section className="bg-white border border-zinc-200 rounded-[14px] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-700" />
          <h2 className="text-lg font-bold tracking-tight text-zinc-900">
            Can AutoReach be trusted? How your data &amp; email are handled
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px] text-zinc-600 leading-relaxed">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-900 block">You control every single email</strong>
              AutoReach never sends emails without you clicking send. Every draft is 100% editable, and if you prefer not to connect a Google App Password in Settings, you can still generate drafts and click Copy or Open in Gmail directly.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-900 block">Built-in 20/day anti-spam protection</strong>
              Direct sending uses a conservative 20-email daily limit and delays between batch sends so your personal Gmail reputation stays healthy and messages land in inboxes, not spam.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-900 block">Honest dates &amp; real projects only</strong>
              Historical hiring cycles are clearly labeled as past-year estimates (never promises), and AI email drafts only cite projects, skills, and links from the resume/profile you provide.
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-1" />
            <div>
              <strong className="text-zinc-900 block">Full export &amp; no forced lock-in</strong>
              Browse Openings, Hiring cycles, Hackathons, and Programs openly without signing up, and export your entire outreach log as CSV or JSON anytime.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
