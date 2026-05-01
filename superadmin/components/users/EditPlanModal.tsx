'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { Check } from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import { Button } from '@/components/ui/button';

interface User {
  id: string;
  email: string;
  name: string;
  plan: 'FREE' | 'PRO' | 'TEAM';
}

interface EditPlanModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
}

const PLANS = [
  { value: 'FREE', label: 'Free', color: 'stone' },
  { value: 'PRO', label: 'Pro', color: 'accent' },
  { value: 'TEAM', label: 'Team', color: 'info' },
] as const;

export default function EditPlanModal({ user, isOpen, onClose }: EditPlanModalProps) {
  const queryClient = useQueryClient();
  const [selectedPlan, setSelectedPlan] = useState<'FREE' | 'PRO' | 'TEAM'>(user.plan);

  const updatePlanMutation = useMutation({
    mutationFn: async (plan: 'FREE' | 'PRO' | 'TEAM') => {
      await api.patch(`/superadmin/users/${user.id}/plan`, { plan });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['superadmin-users'] });
      onClose();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updatePlanMutation.mutate(selectedPlan);
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="Edit Plan"
      description={user.email}
      size="md"
      footer={
        <div className="flex gap-3 w-full">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={updatePlanMutation.isPending}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            onClick={handleSubmit}
            disabled={updatePlanMutation.isPending || selectedPlan === user.plan}
            className="flex-1"
          >
            {updatePlanMutation.isPending ? 'Updating...' : 'Update Plan'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {PLANS.map((plan) => (
          <button
            key={plan.value}
            type="button"
            onClick={() => setSelectedPlan(plan.value)}
            className={`w-full p-4 rounded-lg border-2 transition-all ${
              selectedPlan === plan.value
                ? 'border-accent-primary bg-accent-bg'
                : 'border-whisper bg-paper hover:border-stone'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                  selectedPlan === plan.value
                    ? 'border-accent-primary bg-accent-primary'
                    : 'border-stone'
                }`}>
                  {selectedPlan === plan.value && (
                    <Check className="w-3 h-3 text-paper" />
                  )}
                </div>
                <span className="font-medium text-ink">{plan.label}</span>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                plan.value === 'FREE' ? 'bg-stone/10 text-stone' :
                plan.value === 'PRO' ? 'bg-accent-dim text-accent-primary' :
                'bg-info-bg text-info'
              }`}>
                {plan.value}
              </span>
            </div>
          </button>
        ))}
      </form>
    </Modal>
  );
}
