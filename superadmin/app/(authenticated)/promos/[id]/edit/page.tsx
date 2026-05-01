'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { promosApi, type CreatePromoCodeDto } from '@/lib/api/promos';
import { PromoCodeForm } from '@/components/promos/PromoCodeForm';
import { Button } from '@/components/ui/button';
import { PageTransition } from '@/components/shared';

export default function EditPromoCodePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const {
    data: promo,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['promo', id],
    queryFn: () => promosApi.get(id),
    enabled: !!id,
  });

  const handleSubmit = async (data: CreatePromoCodeDto) => {
    try {
      await promosApi.update(id, data);
      toast.success(`Promo code "${data.code}" updated successfully`);
      router.push('/promos');
    } catch (error: any) {
      const message =
        error.response?.data?.error ||
        error.response?.data?.message ||
        'Failed to update promo code';
      toast.error(message);
    }
  };

  if (isLoading) {
    return (
      <PageTransition>
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-stone" />
        </div>
      </PageTransition>
    );
  }

  if (error || !promo) {
    return (
      <PageTransition>
        <div className="space-y-6">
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
              <h1 className="text-xl font-bold text-ink">Promo Code Not Found</h1>
              <p className="text-sm text-stone">
                The promo code you are looking for does not exist or could not be loaded.
              </p>
            </div>
          </div>
        </div>
      </PageTransition>
    );
  }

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
            <h1 className="text-xl font-bold text-ink">
              Edit Promo Code{' '}
              <span className="font-mono text-accent-primary">{promo.code}</span>
            </h1>
            <p className="text-sm text-stone">
              Update the promotional code configuration
            </p>
          </div>
        </div>

        {/* Form */}
        <div className="max-w-3xl">
          <PromoCodeForm
            initialData={promo}
            onSubmit={handleSubmit}
            isEdit
          />
        </div>
      </div>
    </PageTransition>
  );
}
