'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { agentToolsApi } from '@/lib/api/agentTools';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Info } from 'lucide-react';
import { InlineSpinner } from '@/components/loading';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AgentToolsManagerProps {
  agentId: string;
  agentName: string;
}

/**
 * AgentToolsManager
 * 
 * UI for managing which tools an agent has access to
 * Users can enable/disable tools and add notes
 */
export function AgentToolsManager({ agentId, agentName }: AgentToolsManagerProps) {
  const queryClient = useQueryClient();
  const [selectedTool, setSelectedTool] = useState<any>(null);

  // Fetch agent's tools
  const { data, isLoading } = useQuery({
    queryKey: ['agent-tools', agentId],
    queryFn: () => agentToolsApi.getAgentTools(agentId),
  });

  // Toggle tool mutation
  const toggleMutation = useMutation({
    mutationFn: ({ toolName, isEnabled }: { toolName: string; isEnabled: boolean }) =>
      agentToolsApi.toggleTool(agentId, toolName, isEnabled),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-tools', agentId] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <InlineSpinner size="md" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        Failed to load tools
      </div>
    );
  }

  // Group tools by category
  const toolsByCategory = (data.tools || []).reduce((acc, tool) => {
    if (!acc[tool.category]) {
      acc[tool.category] = [];
    }
    acc[tool.category].push(tool);
    return acc;
  }, {} as Record<string, any[]>);

  const categoryLabels: Record<string, { label: string; emoji: string }> = {
    research: { label: 'Research', emoji: '🔍' },
    design: { label: 'Design & Visualization', emoji: '🎨' },
    collaboration: { label: 'Collaboration', emoji: '👥' },
    analysis: { label: 'Analysis', emoji: '📊' },
    custom: { label: 'Custom', emoji: '⚡' },
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-lg font-semibold">Manage Tools</h3>
          <p className="text-sm text-muted-foreground">
            {data.enabledTools} of {data.totalTools} tools enabled for {agentName}
          </p>
        </div>
      </div>

      {/* Tools by Category */}
      {Object.entries(toolsByCategory).map(([category, tools]) => {
        const categoryInfo = categoryLabels[category] || { label: category, emoji: '🔧' };
        
        return (
          <div key={category}>
            <h4 className="text-md font-medium mb-3 flex items-center gap-2">
              <span>{categoryInfo.emoji}</span>
              <span className="capitalize">{categoryInfo.label}</span>
              <Badge variant="outline" className="ml-2">
                {tools.filter(t => t.isEnabled).length}/{tools.length}
              </Badge>
            </h4>

            <div className="space-y-2">
              {tools.map((tool) => (
                <Card key={tool.name} className={!tool.isEnabled ? 'opacity-60' : ''}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      {/* Toggle Button */}
                      <button
                        onClick={() => {
                          toggleMutation.mutate({
                            toolName: tool.name,
                            isEnabled: !tool.isEnabled,
                          });
                        }}
                        disabled={toggleMutation.isPending}
                        className={`
                          relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent 
                          transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2
                          ${tool.isEnabled ? 'bg-primary' : 'bg-gray-200'}
                          ${toggleMutation.isPending ? 'opacity-50 cursor-not-allowed' : ''}
                        `}
                      >
                        <span
                          className={`
                            pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 
                            transition duration-200 ease-in-out
                            ${tool.isEnabled ? 'translate-x-5' : 'translate-x-0'}
                          `}
                        />
                      </button>

                      {/* Tool Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-sm">{tool.name}</span>
                              {tool.isDefault && (
                                <Badge variant="outline" className="text-xs">
                                  Default
                                </Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                              {tool.description}
                            </p>
                            {tool.notes && (
                              <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 italic">
                                Note: {tool.notes}
                              </p>
                            )}
                          </div>

                          {/* Info Button */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedTool(tool)}
                            className="flex-shrink-0"
                          >
                            <Info className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      })}

      {/* Tool Details Modal */}
      {selectedTool && (
        <Dialog open={!!selectedTool} onOpenChange={() => setSelectedTool(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {selectedTool.name}
                {selectedTool.isDefault && (
                  <Badge variant="outline">Default</Badge>
                )}
              </DialogTitle>
            </DialogHeader>
            
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-medium mb-1">Description</h4>
                <p className="text-sm text-muted-foreground">
                  {selectedTool.description}
                </p>
              </div>

              <div>
                <h4 className="text-sm font-medium mb-1">Category</h4>
                <Badge variant="outline" className="capitalize">
                  {selectedTool.category}
                </Badge>
              </div>

              {selectedTool.roles && selectedTool.roles.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-1">Recommended For</h4>
                  <div className="flex flex-wrap gap-1">
                    {selectedTool.roles.map((role: string) => (
                      <Badge key={role} variant="secondary" className="text-xs">
                        {role === '*' ? 'All Roles' : role.replace('_', ' ')}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {selectedTool.notes && (
                <div>
                  <h4 className="text-sm font-medium mb-1">Notes</h4>
                  <p className="text-sm text-muted-foreground">
                    {selectedTool.notes}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t">
                <Button
                  onClick={() => {
                    toggleMutation.mutate({
                      toolName: selectedTool.name,
                      isEnabled: !selectedTool.isEnabled,
                    });
                    setSelectedTool(null);
                  }}
                  disabled={toggleMutation.isPending}
                  variant={selectedTool.isEnabled ? 'destructive' : 'default'}
                  className="w-full"
                >
                  {toggleMutation.isPending ? (
                    <>
                      <InlineSpinner size="sm" />
                      Updating...
                    </>
                  ) : selectedTool.isEnabled ? (
                    'Disable Tool'
                  ) : (
                    'Enable Tool'
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

