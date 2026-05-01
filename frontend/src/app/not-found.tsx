'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Home, MessageSquare, ArrowLeft, HelpCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function NotFound() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[var(--paper)] flex flex-col items-center justify-center px-6">
      <div className="max-w-[400px] w-full text-center">
        {/* Logo */}
        <Link href="/" className="inline-block mb-10">
          <Image src="/logo.svg" alt="Emotix" width={32} height={32} priority />
        </Link>

        {/* 404 */}
        <div className="text-[72px] font-bold text-[var(--whisper)] leading-none mb-2">
          404
        </div>
        <h1 className="text-lg font-semibold text-[var(--ink)] mb-2">
          Page not found
        </h1>
        <p className="text-sm text-[var(--stone)] mb-8">
          This page doesn't exist or was moved. Here's where you can go instead:
        </p>

        {/* Action buttons */}
        <div className="space-y-2.5 mb-8">
          <Link
            href="/chat"
            className="flex items-center gap-3 w-full p-3.5 bg-white border border-[var(--whisper)] rounded-xl text-left hover:border-[var(--accent)] hover:shadow-sm transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-dim)] flex items-center justify-center shrink-0">
              <MessageSquare size={16} className="text-[var(--accent)]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                Start a Chat
              </div>
              <div className="text-xs text-[var(--stone)]">
                Research your next startup idea
              </div>
            </div>
          </Link>

          <Link
            href="/settings/projects"
            className="flex items-center gap-3 w-full p-3.5 bg-white border border-[var(--whisper)] rounded-xl text-left hover:border-[var(--accent)] hover:shadow-sm transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-dim)] flex items-center justify-center shrink-0">
              <Home size={16} className="text-[var(--accent)]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                Your Products
              </div>
              <div className="text-xs text-[var(--stone)]">
                View and manage your projects
              </div>
            </div>
          </Link>

          <Link
            href="/support"
            className="flex items-center gap-3 w-full p-3.5 bg-white border border-[var(--whisper)] rounded-xl text-left hover:border-[var(--accent)] hover:shadow-sm transition-all group"
          >
            <div className="w-9 h-9 rounded-lg bg-[var(--accent-dim)] flex items-center justify-center shrink-0">
              <HelpCircle size={16} className="text-[var(--accent)]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                Support
              </div>
              <div className="text-xs text-[var(--stone)]">
                Get help or report an issue
              </div>
            </div>
          </Link>
        </div>

        {/* Go back */}
        <button
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--stone)] hover:text-[var(--ink)] transition-colors"
        >
          <ArrowLeft size={14} />
          Go back
        </button>
      </div>
    </div>
  );
}
