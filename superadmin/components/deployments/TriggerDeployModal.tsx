'use client';

import { useState } from 'react';
import { Modal } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Rocket } from 'lucide-react';

interface TriggerDeployModalProps {
  open: boolean;
  onClose: () => void;
  onTrigger: (service: string, branch: string) => void;
  loading?: boolean;
}

const services = [
  { value: 'backend', label: 'Backend' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'superadmin', label: 'SuperAdmin' },
  { value: 'landing-page', label: 'Landing Page' },
];

export function TriggerDeployModal({ open, onClose, onTrigger, loading }: TriggerDeployModalProps) {
  const [service, setService] = useState('');
  const [branch, setBranch] = useState('main');

  const handleTrigger = () => {
    if (service && branch) {
      onTrigger(service, branch);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Trigger Deployment"
      size="sm"
      footer={
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={handleTrigger}
            disabled={!service || !branch || loading}
            className="bg-accent-primary hover:bg-accent-hover text-white"
          >
            <Rocket size={14} className="mr-1.5" />
            {loading ? 'Deploying...' : 'Deploy'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label className="text-sm text-ink">Service</Label>
          <Select value={service} onValueChange={setService}>
            <SelectTrigger className="border-whisper">
              <SelectValue placeholder="Select service..." />
            </SelectTrigger>
            <SelectContent>
              {services.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="text-sm text-ink">Branch</Label>
          <Input
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            placeholder="main"
            className="border-whisper"
          />
        </div>
      </div>
    </Modal>
  );
}
