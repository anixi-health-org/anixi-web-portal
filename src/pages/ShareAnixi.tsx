import React, { useEffect, useState } from 'react';
import { Check, Copy, Mail, Share2 } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { PageShell } from '../components/page-layout';
import { SharePageSkeleton } from '../components/ui';
import { portalStatGrid } from '../lib/portalGlass';
import { ANDROID_APP_LINK, IOS_APP_LINK } from '../lib/appStoreLinks';
import { getDoctorReferral, getReferralStats, logInvitation } from '../services/referralService';
import clsx from 'clsx';

const fieldClass =
  'glass-input w-full rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0';

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-stat rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-anixi-green">{icon}</span>
        <h2 className="font-heading text-base font-semibold text-[#0E2340]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

export const ShareAnixi: React.FC = () => {
  const { user } = useAuth();
  const [referralLink, setReferralLink] = useState('');
  const [stats, setStats] = useState({ sent: 0, accepted: 0 });
  const [inviteEmail, setInviteEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const referral = await getDoctorReferral(user.id);
        if (referral?.referralLink) {
          setReferralLink(referral.referralLink);
        }
        const referralStats = await getReferralStats(user.id);
        setStats(referralStats);
      } catch {
        setError('Could not load your referral link. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [user?.id]);

  const handleCopy = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      if (user?.id) {
        await logInvitation(user.id, undefined, 'link');
      }
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy link to clipboard.');
    }
  };

  const handleEmailInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !inviteEmail.trim()) return;

    setSending(true);
    setError(null);
    setMessage(null);

    try {
      await logInvitation(user.id, inviteEmail.trim(), 'email');
      const referralStats = await getReferralStats(user.id);
      setStats(referralStats);
      setInviteEmail('');
      setMessage(`Invitation logged for ${inviteEmail.trim()}. Share your link with them directly.`);
    } catch {
      setError('Failed to log invitation. Please try again.');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <PageShell>
        <SharePageSkeleton />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="clinic-panel overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Grow"
          title="Share Anixi"
          description="Invite colleagues and Patients to join the platform with your referral link."
        />
        <div className="space-y-5 p-4 sm:p-5">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
          ) : null}
          {message ? (
            <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{message}</div>
          ) : null}

          <div className={clsx(portalStatGrid)}>
            <div className="glass-stat rounded-2xl p-4 sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#65758b]">Invitations sent</p>
              <p className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0E2340]">{stats.sent}</p>
            </div>
            <div className="glass-stat rounded-2xl p-4 sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#65758b]">Invitations accepted</p>
              <p className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#0E2340]">{stats.accepted}</p>
            </div>
          </div>

          <Section title="Your referral link" icon={<Share2 className="h-5 w-5" />}>
            <p className="mb-3 text-sm leading-relaxed text-[#65758b]">
              Share this link so patients can register on the web or download the mobile app.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input readOnly value={referralLink} className={fieldClass} aria-label="Referral link" />
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!referralLink}
                className="btn-primary inline-flex h-11 shrink-0 items-center justify-center gap-2 px-5 disabled:opacity-50"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </Section>

          <Section title="Invite by email" icon={<Mail className="h-5 w-5" />}>
            <form onSubmit={(e) => void handleEmailInvite(e)} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@example.com"
                className={fieldClass}
                required
              />
              <button
                type="submit"
                disabled={sending}
                className="btn-primary inline-flex h-11 shrink-0 items-center justify-center px-5 disabled:opacity-50"
              >
                {sending ? 'Saving…' : 'Log invite'}
              </button>
            </form>
            <p className="mt-2 text-xs text-[#65758b]">
              We track invitations here. Copy your link and send it to them directly.
            </p>
          </Section>

          <Section title="Download Anixi Health app" icon={<Share2 className="h-5 w-5" />}>
            <p className="mb-4 text-sm text-[#65758b]">Share the mobile app with your patients and colleagues.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                href={IOS_APP_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-gradient-to-r from-[#0E2340] to-[#1a3a5c] px-4 py-4 text-white shadow-sm transition hover:shadow-md"
              >
                <p className="text-xs opacity-80">Download for</p>
                <p className="text-lg font-semibold">iOS</p>
              </a>
              <a
                href={ANDROID_APP_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-gradient-to-r from-anixi-green to-[#365c4f] px-4 py-4 text-white shadow-sm transition hover:shadow-md"
              >
                <p className="text-xs opacity-80">Download for</p>
                <p className="text-lg font-semibold">Android</p>
              </a>
            </div>
          </Section>
        </div>
      </div>
    </PageShell>
  );
};

export default ShareAnixi;
