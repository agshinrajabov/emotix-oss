'use client';

import { useState, useEffect } from 'react';
import { 
  ArrowDownCircle, 
  ArrowUpCircle, 
  Coins, 
  RefreshCw,
  Calendar,
  Bot,
  FileText,
  Sparkles,
  Gift,
  AlertCircle
} from 'lucide-react';
import { getCreditTransactions, CreditTransaction } from '@/lib/api/credits';
interface CreditHistoryProps {
  limit?: number;
  showLoadMore?: boolean;
}

export function CreditHistory({ limit = 10, showLoadMore = true }: CreditHistoryProps) {
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    loadTransactions();
  }, []);

  const loadTransactions = async (append = false) => {
    try {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setOffset(0);
      }

      const data = await getCreditTransactions({
        limit,
        offset: append ? offset : 0,
      });

      if (append) {
        setTransactions((prev) => [...prev, ...data.transactions]);
      } else {
        setTransactions(data.transactions);
      }
      setTotal(data.total);
      setOffset((prev) => prev + data.transactions.length);
    } catch (err) {
      console.error('Failed to load transactions:', err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const getTransactionIcon = (type: CreditTransaction['type']) => {
    switch (type) {
      case 'usage':
        return <ArrowDownCircle className="h-5 w-5 text-red-500" />;
      case 'purchase':
      case 'auto_refill':
        return <ArrowUpCircle className="h-5 w-5 text-green-500" />;
      case 'subscription_allocation':
        return <Calendar className="h-5 w-5 text-blue-500" />;
      case 'bonus':
        return <Gift className="h-5 w-5 text-purple-500" />;
      case 'rollover':
        return <RefreshCw className="h-5 w-5 text-amber-500" />;
      case 'refund':
        return <ArrowUpCircle className="h-5 w-5 text-emerald-500" />;
      case 'adjustment':
        return <Sparkles className="h-5 w-5 text-indigo-500" />;
      case 'expiry':
        return <AlertCircle className="h-5 w-5 text-gray-500" />;
      default:
        return <Coins className="h-5 w-5 text-gray-500" />;
    }
  };

  const getTransactionLabel = (type: CreditTransaction['type']) => {
    switch (type) {
      case 'usage':
        return 'Used';
      case 'purchase':
        return 'Purchased';
      case 'auto_refill':
        return 'Auto-refill';
      case 'subscription_allocation':
        return 'Monthly Credits';
      case 'bonus':
        return 'Bonus';
      case 'rollover':
        return 'Rollover';
      case 'refund':
        return 'Refund';
      case 'adjustment':
        return 'Adjustment';
      case 'expiry':
        return 'Expired';
      default:
        return type;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      const hours = Math.floor(diff / (1000 * 60 * 60));
      if (hours === 0) {
        const minutes = Math.floor(diff / (1000 * 60));
        return minutes <= 1 ? 'Just now' : `${minutes}m ago`;
      }
      return `${hours}h ago`;
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days < 7) {
      return `${days}d ago`;
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="text-center py-8">
        <Coins className="h-12 w-12 mx-auto text-gray-300 mb-3" />
        <p className="text-gray-500">No transactions yet</p>
        <p className="text-sm text-gray-400">Your credit activity will appear here</p>
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-3">
        {transactions.map((tx) => (
          <div
            key={tx.id}
            className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
          >
            {/* Icon */}
            <div className="flex-shrink-0 mt-0.5">
              {getTransactionIcon(tx.type)}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-gray-900 text-sm">
                  {getTransactionLabel(tx.type)}
                </span>
                <span className="text-xs text-gray-400">
                  {formatDate(tx.createdAt)}
                </span>
              </div>
              <p className="text-sm text-gray-600 truncate">
                {tx.description}
              </p>
              {tx.metadata?.toolName && (
                <div className="flex items-center gap-1 mt-1">
                  <Bot className="h-3 w-3 text-gray-400" />
                  <span className="text-xs text-gray-500">
                    {tx.metadata.toolName.replace(/_/g, ' ')}
                  </span>
                </div>
              )}
              {tx.metadata?.taskTitle && (
                <div className="flex items-center gap-1 mt-1">
                  <FileText className="h-3 w-3 text-gray-400" />
                  <span className="text-xs text-gray-500 truncate">
                    {tx.metadata.taskTitle}
                  </span>
                </div>
              )}
            </div>

            {/* Amount */}
            <div className="flex-shrink-0 text-right">
              <span
                className={`
                  font-semibold text-sm
                  ${tx.amount >= 0 ? 'text-green-600' : 'text-red-600'}
                `}
              >
                {tx.amount >= 0 ? '+' : ''}{Math.round(tx.amount).toLocaleString()}
              </span>
              <p className="text-xs text-gray-400">
                Balance: {Math.round(tx.balanceAfter).toLocaleString()}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Load More */}
      {showLoadMore && transactions.length < total && (
        <div className="mt-4 text-center">
          <button
            onClick={() => loadTransactions(true)}
            disabled={loadingMore}
            className="px-4 py-2 text-sm font-medium text-violet-600 hover:text-violet-700 disabled:opacity-50"
          >
            {loadingMore ? (
              <span className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Loading...
              </span>
            ) : (
              `Load more (${total - transactions.length} remaining)`
            )}
          </button>
        </div>
      )}
    </div>
  );
}

