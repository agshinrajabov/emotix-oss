'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { promosApi, type CreatePromoCodeDto } from '@/lib/api/promos';
import { PromoCodeForm } from '@/components/promos/PromoCodeForm';
import { Button } from '@/components/ui/button';
import { PageTransition } from '@/components/shared';

export default function NewPromoCodePage() {
  const router = useRouter();

  const handleSubmit = async (data: CreatePromoCodeDto) => {
    try {
      await promosApi.create(data);
      toast.success(`Promo code "${data.code}" created successfully`);
      router.push('/promos');
    } catch (error: any) {
      const message =
        error.response?.data?.error ||
        error.response?.data?.message ||
        'Failed to create promo code';
      toast.error(message);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push('/promos')}
            className="h-8 w-8"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-bold text-ink">New Promo Code</h1>
            <p className="text-sm text-stone">Create a new promotional code for distribution</p>
          </div>
        </div>

        {/* Form */}
        <div className="max-w-3xl">
          <PromoCodeForm onSubmit={handleSubmit} />
        </div>
      </div>
    </PageTransition>
  );
}
