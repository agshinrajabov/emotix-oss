'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

interface Tab {
  value: string;
  label: string;
  content: React.ReactNode;
  count?: number;
}

interface TabBarProps {
  tabs: Tab[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

export function TabBar({ tabs, defaultValue, value, onValueChange, className }: TabBarProps) {
  return (
    <Tabs defaultValue={defaultValue || tabs[0]?.value} value={value} onValueChange={onValueChange} className={className}>
      <TabsList className="bg-transparent border-b border-whisper rounded-none w-full justify-start h-auto p-0 gap-0">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className={cn(
              'rounded-none border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-stone',
              'data-[state=active]:border-accent-primary data-[state=active]:text-accent-primary data-[state=active]:shadow-none',
              'hover:text-ink'
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 text-xs text-stone">({tab.count})</span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="mt-4">
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
