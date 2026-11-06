import React, { useState } from 'react';
import { ChevronDownIcon, EnvelopeIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { ClinicPanelHeader } from '../components/clinic/ClinicPanelHeader';
import { PageShell } from '../components/page-layout';
import { useAuth } from '../hooks/useAuth';
import { submitSupportRequest } from '../services/supportService';

const fieldClass =
  'glass-input w-full rounded-xl border px-3 py-2.5 text-sm shadow-none ring-0 focus:ring-0';

export const Support: React.FC = () => {
  const { user } = useAuth();
  const [activeAccordion, setActiveAccordion] = useState<number | null>(null);
  const [formStatus, setFormStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [formData, setFormData] = useState({
    subject: '',
    message: '',
  });

  const faqs = [
    {
      question: 'How do I manage my patients?',
      answer:
        'Open Patients & Appointments to see Warriors assigned to you, the clinic roster, and sharing requests. Use search and filters on the Assigned tab to find someone quickly.',
    },
    {
      question: 'How do I schedule appointments?',
      answer:
        'Go to Patients & Appointments → Appointments. Use New appointment or open an existing slot from the list. Pending confirmations appear at the top when action is needed.',
    },
    {
      question: 'How do I update my professional profile?',
      answer:
        'Open your profile menu → Professional profile. Update personal, professional, and (for independent practices) practice details, then Save profile.',
    },
    {
      question: 'How do I share Anixi with colleagues?',
      answer:
        'Open Content library (if your practice uses it) or ask your practice admin for the team referral link. You can also share app store links from Anixi marketing materials.',
    },
  ];

  const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setErrorMessage('');
    if (formStatus === 'error') {
      setFormStatus('idle');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setErrorMessage('You must be signed in to contact support.');
      setFormStatus('error');
      return;
    }
    if (!formData.subject.trim() || !formData.message.trim()) {
      setErrorMessage('Please fill in all fields');
      setFormStatus('error');
      return;
    }
    if (formData.message.trim().length < 10) {
      setErrorMessage('Message must be at least 10 characters');
      setFormStatus('error');
      return;
    }

    setFormStatus('submitting');
    setErrorMessage('');

    try {
      await submitSupportRequest(user.id, formData.subject, formData.message);
      setFormStatus('success');
      setFormData({ subject: '', message: '' });
      setTimeout(() => setFormStatus('idle'), 5000);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to send message');
      setFormStatus('error');
    }
  };

  return (
    <PageShell>
      <div className="clinic-panel overflow-hidden">
        <ClinicPanelHeader
          title="Support"
          description="Find answers to common questions or send a message to our team."
        />

        <div className="space-y-5 p-4 sm:p-5">
          <a
            href="mailto:support@anixihealth.com"
            className="glass-stat flex items-start gap-4 rounded-2xl p-4 transition hover:shadow-[var(--glass-shadow)] sm:p-5"
          >
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eef4f1] text-anixi-green">
              <EnvelopeIcon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-semibold text-[#0E2340]">Email support</h3>
              <p className="mt-0.5 text-sm text-[#65758b]">support@anixihealth.com</p>
            </div>
          </a>

          <section className="clinic-table-shell overflow-hidden">
            <div className="clinic-table-head px-4 py-3 sm:px-5">
              <h2 className="text-base font-semibold text-[#0E2340]">Frequently asked questions</h2>
            </div>
            <div className="divide-y divide-[#eef2f6]">
              {faqs.map((faq, index) => {
                const open = activeAccordion === index;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      onClick={() => setActiveAccordion(open ? null : index)}
                      className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left sm:px-5"
                      aria-expanded={open}
                    >
                      <span className="text-sm font-semibold text-[#344256] sm:text-base">{faq.question}</span>
                      <ChevronDownIcon
                        className={clsx('h-5 w-5 shrink-0 text-[#65758b] transition-transform', open && 'rotate-180')}
                        aria-hidden
                      />
                    </button>
                    {open ? (
                      <p className="border-t border-[#eef2f6] px-4 pb-4 text-sm leading-relaxed text-[#65758b] sm:px-5">
                        {faq.answer}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glass-stat rounded-2xl p-4 sm:p-5">
            <h2 className="text-base font-semibold text-[#0E2340]">Contact support</h2>
            <p className="mt-1 text-sm text-[#65758b]">Can&apos;t find what you need? Send us a message.</p>
            <form onSubmit={(e) => void handleFormSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label htmlFor="support-subject" className="mb-1.5 block text-sm font-medium text-[#344256]">
                  Subject
                </label>
                <input
                  id="support-subject"
                  type="text"
                  name="subject"
                  value={formData.subject}
                  onChange={handleFormChange}
                  placeholder="e.g. Help with invoices"
                  disabled={formStatus === 'submitting'}
                  className={fieldClass}
                  required
                />
              </div>
              <div>
                <label htmlFor="support-message" className="mb-1.5 block text-sm font-medium text-[#344256]">
                  Message
                </label>
                <textarea
                  id="support-message"
                  name="message"
                  value={formData.message}
                  onChange={handleFormChange}
                  placeholder="Describe your issue or question…"
                  rows={5}
                  disabled={formStatus === 'submitting'}
                  className={clsx(fieldClass, 'resize-y')}
                  required
                />
                <p className="mt-1 text-xs text-[#65758b]">
                  Minimum 10 characters · {formData.message.length} typed
                </p>
              </div>
              {errorMessage ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {errorMessage}
                </div>
              ) : null}
              {formStatus === 'success' ? (
                <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
                  <p className="font-semibold">Message sent</p>
                  <p className="mt-0.5">We typically respond within one business day.</p>
                </div>
              ) : null}
              <button
                type="submit"
                disabled={formStatus === 'submitting' || formStatus === 'success'}
                className="btn-primary h-11 w-full disabled:opacity-60 sm:w-auto sm:px-8"
              >
                {formStatus === 'submitting'
                  ? 'Sending…'
                  : formStatus === 'success'
                    ? 'Sent'
                    : formStatus === 'error'
                      ? 'Try again'
                      : 'Send message'}
              </button>
            </form>
          </section>

          <p className="rounded-xl border border-[#dbe8e3] bg-[#eef6f2] px-4 py-3 text-sm leading-relaxed text-[#425950]">
            <span className="font-semibold">Response time:</span> Our team usually replies within 24 hours on
            business days. For urgent clinical issues, contact your practice administrator or emergency services
            as appropriate.
          </p>
        </div>
      </div>
    </PageShell>
  );
};

export default Support;
