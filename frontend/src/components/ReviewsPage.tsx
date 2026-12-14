import React, { useEffect, useState } from 'react';
import { Star, Trash2, Send, CheckCircle2, X, MessageSquare } from 'lucide-react';
import { apiCreateReview, apiDeleteReview, apiGetReviews } from '../api';
import type { AuthUser, ReviewsResponse } from '../types';

interface ReviewsPageProps {
  user: AuthUser | null;
  onOpenAuth: () => void;
}

export const ReviewsPage: React.FC<ReviewsPageProps> = ({ user, onOpenAuth }) => {
  const [data, setData] = useState<ReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadReviews = async () => {
    setLoading(true);
    try {
      const res: ReviewsResponse = await apiGetReviews();
      setData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load reviews.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const updated = await apiCreateReview({
        rating,
        title: title.trim() || undefined,
        comment: comment.trim(),
      });
      setData(updated);
      setTitle('');
      setComment('');
      setRating(5);
      setSuccessMsg('Thanks! Your review has been published.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    setErrorMsg(null);
    try {
      const updated = await apiDeleteReview(id);
      setData(updated);
      setSuccessMsg('Review deleted.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete review.');
    }
  };

  const total = data?.totalReviews || 0;
  const avg = data?.averageRating || 0;
  const reviews = data?.reviews || [];

  return (
    <div className="space-y-6 pb-12 font-sans text-[#18181B]">
      {/* Header */}
      <header className="space-y-1.5 border-b border-zinc-200 pb-5">
        <h1 className="text-[24px] font-bold tracking-tight text-zinc-950">
          Student reviews &amp; ratings
        </h1>
        <p className="text-[14px] text-zinc-600 max-w-2xl">
          Honest feedback from students using AutoReach for off-campus applications, batch tracking, and recruiter cold emails.
        </p>
      </header>

      {/* Summary + Write Review Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-5 items-start">
        {/* Left: Rating Summary */}
        <div className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-4">
          <div className="flex items-baseline gap-2.5">
            <span className="text-[36px] font-bold tracking-tight text-zinc-950">
              {total > 0 ? avg.toFixed(1) : '—'}
            </span>
            <span className="text-sm text-zinc-500 font-medium">/ 5.0</span>
          </div>

          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`w-4 h-4 ${
                  star <= Math.round(avg)
                    ? 'fill-[#F5B400] text-[#F5B400]'
                    : 'text-zinc-300'
                }`}
              />
            ))}
            <span className="ml-2 text-[12.5px] text-zinc-500">
              {total} {total === 1 ? 'review' : 'reviews'}
            </span>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-zinc-100">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = data?.breakdown?.[star] || 0;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-[12px] text-zinc-600">
                  <span className="w-7 font-medium">{star}★</span>
                  <div className="flex-1 h-2 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#F5B400] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-right text-zinc-400 tabular-nums">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Write a Review Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-zinc-200 rounded-[14px] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold text-zinc-950">Write a review</h2>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-0.5 cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 transition-colors ${
                        active ? 'fill-[#F5B400] text-[#F5B400]' : 'text-zinc-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12.5px] text-emerald-900 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{successMsg}</span>
              </span>
              <button type="button" onClick={() => setSuccessMsg(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={90}
            placeholder="Short headline (optional, e.g. 'Helped me catch 2028 batch openings early')"
            className="w-full h-9 px-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />

          <textarea
            required
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1200}
            placeholder="Share what worked well, how accurate the openings were, or what we should improve..."
            className="w-full p-3 rounded-lg border border-zinc-200 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-400"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-[12px] text-zinc-500">
              {user
                ? `Posting as ${user.name}`
                : 'Sign in with your account to submit a verified review.'}
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-[#141210] hover:bg-zinc-800 disabled:opacity-50 text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Submitting...' : user ? 'Post review' : 'Sign in to post'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Reviews List */}
      <div className="space-y-3">
        <h2 className="text-[13px] font-semibold uppercase tracking-wider text-zinc-500">
          All reviews ({total})
        </h2>

        {loading ? (
          <div className="py-10 text-center bg-white border border-zinc-200 rounded-[14px] text-sm text-zinc-500">
            Loading student reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="py-12 text-center bg-white border border-zinc-200 rounded-[14px] px-4">
            <MessageSquare className="w-7 h-7 text-zinc-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-zinc-800">No reviews yet</p>
            <p className="text-xs text-zinc-500 mt-1">
              Be the first student to rate AutoReach and share your feedback above.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white border border-zinc-200 rounded-[14px] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[14px] text-zinc-950">
                        {rev.authorName}
                      </span>
                      {rev.authorBatch && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                          {rev.authorBatch}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 mt-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= rev.rating ? 'fill-[#F5B400] text-[#F5B400]' : 'text-zinc-200'
                          }`}
                        />
                      ))}
                      <span className="text-[11.5px] text-zinc-400 ml-1.5">
                        {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  {rev.isOwner && (
                    <button
                      onClick={() => handleDelete(rev.id)}
                      title="Delete your review"
                      className="p-1.5 rounded-md text-zinc-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {rev.title && (
                  <h3 className="text-[13.5px] font-semibold text-zinc-900">{rev.title}</h3>
                )}

                <p className="text-[13px] text-zinc-700 leading-relaxed whitespace-pre-wrap">
                  {rev.comment}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
