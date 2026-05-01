'use client';

import React, { useState } from 'react';
import {
  Mail,
  MessageCircle,
  FileText,
  HelpCircle,
  Send,
  Paperclip,
  X,
  Inbox,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { supportApi, SupportTicket } from '@/lib/api/support';
import { useAuthStore } from '@/lib/store/authStore';
import { SupportTicketConversation } from './SupportTicketConversation';
import { format } from 'date-fns';

// --- FAQ Data (updated for current product) ---
const faqs = [
  {
    category: 'Getting Started',
    items: [
      {
        q: 'What is Emotix?',
        a: 'Emotix is an AI-powered research platform for startup founders. Describe your idea in a chat, and our AI agents will conduct market research, competitor analysis, and product strategy — all in one conversation.',
      },
      {
        q: 'How do I start a research session?',
        a: 'Go to Chat and type your startup idea or question. Our AI agents will automatically research, analyze competitors, and deliver structured insights — no setup needed.',
      },
      {
        q: 'What kind of research can Emotix do?',
        a: 'Market sizing, competitor analysis, user persona creation, product-market fit validation, pricing strategy, go-to-market plans, and more. Just describe what you need.',
      },
    ],
  },
  {
    category: 'Credits & Billing',
    items: [
      {
        q: 'How do credits work?',
        a: 'Each chat message costs 1–3 credits depending on complexity. Simple messages (1–2 agents) cost 1 credit, complex messages (3+ agents) cost 2, web search costs 2, and deep research costs 3 credits.',
      },
      {
        q: 'What plans are available?',
        a: 'Free (14-day trial), Starter at $19/mo (30 queries), and Pro at $49/mo (unlimited queries).',
      },
      {
        q: 'Can I buy extra credits?',
        a: 'Yes! Top-up credits come in 25-credit blocks at $10 each (up to 100 credits at $40). They\'re valid for 12 months and used after your monthly and daily credits.',
      },
      {
        q: 'Do unused credits roll over?',
        a: 'On Starter and Pro plans, unused monthly credits roll over for 1 month. Daily bonus credits reset at midnight UTC and don\'t accumulate. Top-up credits are valid for 12 months.',
      },
    ],
  },
  {
    category: 'Account & Security',
    items: [
      {
        q: 'How is my data protected?',
        a: 'All data is encrypted in transit (TLS) and at rest. We follow industry-standard security practices and comply with GDPR. Your data is never shared with third parties.',
      },
      {
        q: 'Can I delete my account?',
        a: 'Yes. Go to Settings and scroll to the Danger Zone. Account deletion is permanent and removes all your data, sessions, and products.',
      },
      {
        q: 'What browsers are supported?',
        a: 'Chrome 90+, Firefox 88+, Safari 14+, and Edge 90+. We recommend the latest version of your browser for the best experience.',
      },
    ],
  },
];

// --- Category options for contact form ---
const categories = [
  { id: 'technical', label: 'Technical Issue', icon: HelpCircle },
  { id: 'billing', label: 'Billing', icon: FileText },
  { id: 'feature', label: 'Feature Request', icon: MessageCircle },
  { id: 'general', label: 'General', icon: Mail },
] as const;

// --- Status badge ---
function StatusBadge({ status }: { status: SupportTicket['status'] }) {
  const config = {
    open: { label: 'Open', color: 'var(--info)', bg: 'rgba(59,130,246,0.1)' },
    in_progress: { label: 'In Progress', color: 'var(--warning)', bg: 'rgba(245,158,11,0.1)' },
    resolved: { label: 'Resolved', color: 'var(--success)', bg: 'rgba(16,185,129,0.1)' },
    closed: { label: 'Closed', color: 'var(--stone)', bg: 'var(--whisper)' },
  }[status];

  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium"
      style={{ color: config.color, backgroundColor: config.bg }}
    >
      {config.label}
    </span>
  );
}

export function SupportPage() {
  const { user } = useAuthStore();
  const [tab, setTab] = useState<'contact' | 'tickets' | 'faq'>('contact');

  // Contact form state
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Tickets
  const { data: tickets = [], isLoading: ticketsLoading } = useQuery({
    queryKey: ['support-tickets'],
    queryFn: supportApi.getTickets,
    enabled: tab === 'tickets',
  });
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // FAQ accordion
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const allowed = [
      'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp',
      'video/mp4', 'video/webm',
      'application/pdf', 'text/plain',
    ];
    const valid = files.filter(f => {
      if (!allowed.includes(f.type)) { toast.error(`Unsupported file: ${f.name}`); return false; }
      if (f.size > 10 * 1024 * 1024) { toast.error(`File too large: ${f.name} (max 10MB)`); return false; }
      return true;
    });
    setAttachments(prev => [...prev, ...valid]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category || !subject || !message || !email) {
      toast.error('Please fill in all fields');
      return;
    }
    setIsSubmitting(true);
    try {
      await supportApi.createTicket({
        category: category as 'technical' | 'billing' | 'feature' | 'general',
        subject,
        message,
        email,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      toast.success('Ticket submitted! We\'ll respond within 24 hours.');
      setCategory('');
      setSubject('');
      setMessage('');
      setEmail(user?.email || '');
      setAttachments([]);
      setTab('tickets');
    } catch (error) {
      toast.error('Failed to submit ticket. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs = [
    { id: 'contact' as const, label: 'Contact Us', icon: Send },
    { id: 'tickets' as const, label: 'My Tickets', icon: Inbox },
    { id: 'faq' as const, label: 'FAQ', icon: HelpCircle },
  ];

  return (
    <div className="h-full overflow-y-auto bg-[var(--paper)]">
      <div className="max-w-[640px] mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-lg font-semibold text-[var(--ink)]">Support</h1>
          <p className="text-xs text-[var(--stone)]">
            Get help, track tickets, or browse common questions
          </p>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-white border border-[var(--whisper)] rounded-lg">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center justify-center gap-2 flex-1 py-2 text-sm font-medium rounded-md transition-all ${
                tab === t.id
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--stone)] hover:text-[var(--ink)] hover:bg-[var(--paper)]'
              }`}
            >
              <t.icon size={14} />
              {t.label}
            </button>
          ))}
        </div>

        {/* === Contact Tab === */}
        {tab === 'contact' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Category */}
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-2">Category</label>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-lg border-2 text-left transition-all ${
                      category === cat.id
                        ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
                        : 'border-[var(--whisper)] hover:border-[var(--stone)] bg-white'
                    }`}
                  >
                    <cat.icon size={16} className={category === cat.id ? 'text-[var(--accent)]' : 'text-[var(--stone)]'} />
                    <span className="text-sm font-medium text-[var(--ink)]">{cat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Email */}
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors"
              />
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your issue"
                required
                className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors"
              />
            </div>

            {/* Message */}
            <div>
              <label className="block text-xs font-medium text-[var(--ink)] mb-1.5">Message</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue in detail..."
                required
                rows={5}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[var(--whisper)] bg-white text-[var(--ink)] placeholder:text-[var(--stone)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-dim)] transition-colors resize-none"
              />
            </div>

            {/* Attachments */}
            <div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] cursor-pointer hover:underline">
                  <Paperclip size={13} />
                  Attach files
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileUpload}
                    accept="image/*,video/mp4,video/webm,application/pdf,text/plain"
                  />
                </label>
                <span className="text-[11px] text-[var(--stone)]">Max 10MB per file</span>
              </div>

              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {attachments.map((file, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-1.5 px-2.5 py-1 bg-[var(--paper)] border border-[var(--whisper)] rounded-md text-xs text-[var(--ink)]"
                    >
                      {file.name.length > 20 ? file.name.slice(0, 20) + '...' : file.name}
                      <button
                        type="button"
                        onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))}
                        className="text-[var(--stone)] hover:text-[var(--error)]"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center justify-center gap-2 w-full h-10 text-sm font-medium text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <InlineSpinner size="md" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send size={14} />
                  Submit Ticket
                </>
              )}
            </button>
          </form>
        )}

        {/* === Tickets Tab === */}
        {tab === 'tickets' && (
          <div className="space-y-3">
            {ticketsLoading ? (
              <div className="flex items-center justify-center py-12">
                <InlineSpinner size="lg" />
              </div>
            ) : tickets.length === 0 ? (
              <div className="text-center py-12">
                <Inbox size={32} className="mx-auto mb-3 text-[var(--whisper)]" />
                <p className="text-sm text-[var(--stone)]">No tickets yet</p>
                <p className="text-xs text-[var(--stone)] mt-1">
                  Submit a ticket from the Contact Us tab
                </p>
              </div>
            ) : (
              tickets.map((ticket: SupportTicket) => (
                <button
                  key={ticket.id}
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className="w-full text-left p-4 bg-white border border-[var(--whisper)] rounded-xl hover:border-[var(--accent)] transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">
                        {ticket.subject}
                      </p>
                      <p className="text-xs text-[var(--stone)] mt-1 line-clamp-1">
                        {ticket.message}
                      </p>
                    </div>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <div className="flex items-center gap-3 mt-2.5 text-[11px] text-[var(--stone)]">
                    <span className="capitalize">{ticket.category}</span>
                    <span>·</span>
                    <span>{format(new Date(ticket.createdAt), 'MMM d, yyyy')}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {/* === FAQ Tab === */}
        {tab === 'faq' && (
          <div className="space-y-5">
            {faqs.map((section) => (
              <div key={section.category}>
                <h3 className="text-xs font-semibold text-[var(--stone)] uppercase tracking-wider mb-2">
                  {section.category}
                </h3>
                <div className="bg-white border border-[var(--whisper)] rounded-xl overflow-hidden divide-y divide-[var(--whisper)]">
                  {section.items.map((item) => {
                    const key = `${section.category}-${item.q}`;
                    const isOpen = openFaq === key;
                    return (
                      <div key={key}>
                        <button
                          onClick={() => setOpenFaq(isOpen ? null : key)}
                          className="w-full flex items-center justify-between p-4 text-left hover:bg-[var(--paper)] transition-colors"
                        >
                          <span className="text-sm font-medium text-[var(--ink)] pr-4">
                            {item.q}
                          </span>
                          {isOpen ? (
                            <ChevronUp size={16} className="shrink-0 text-[var(--stone)]" />
                          ) : (
                            <ChevronDown size={16} className="shrink-0 text-[var(--stone)]" />
                          )}
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-4 text-sm text-[var(--stone)] leading-relaxed">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Direct contact info */}
        <div className="text-center pt-2 pb-4">
          <p className="text-xs text-[var(--stone)]">
            Need urgent help? Email us at{' '}
            <a href="mailto:support@emotix.co" className="text-[var(--accent)] hover:underline">
              support@emotix.co
            </a>
          </p>
        </div>
      </div>

      {/* Ticket Conversation Modal */}
      {selectedTicketId && (
        <SupportTicketConversation
          ticketId={selectedTicketId}
          isOpen={!!selectedTicketId}
          onClose={() => setSelectedTicketId(null)}
        />
      )}
    </div>
  );
}
