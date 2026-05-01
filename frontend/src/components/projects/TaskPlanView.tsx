'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { CheckCircle2, Circle, Clock, AlertCircle } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

interface SubTask {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'blocked';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  progress: number;
}

interface TaskPlanViewProps {
  taskId: string;
  taskTitle: string;
  subtasks: SubTask[];
  overallProgress: number;
  isPlanGenerated: boolean;
}

const statusIcons = {
  pending: <Circle className="w-4 h-4 text-gray-400" />,
  in_progress: <Clock className="w-4 h-4 text-blue-500 animate-pulse" />,
  completed: <CheckCircle2 className="w-4 h-4 text-green-500" />,
  blocked: <AlertCircle className="w-4 h-4 text-red-500" />,
};

const priorityColors = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
};

const statusColors = {
  pending: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  blocked: 'bg-red-100 text-red-700',
};

export function TaskPlanView({
  taskTitle,
  subtasks,
  overallProgress,
  isPlanGenerated,
}: TaskPlanViewProps) {
  if (!isPlanGenerated || subtasks.length === 0) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-muted-foreground">
          <p>No task plan generated yet.</p>
          <p className="text-sm mt-2">
            Task plan will be automatically created when the task is assigned to an agent.
          </p>
        </CardContent>
      </Card>
    );
  }

  const completedCount = subtasks.filter((st) => st.status === 'completed').length;
  const inProgressCount = subtasks.filter((st) => st.status === 'in_progress').length;
  const totalCount = subtasks.length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Task Plan: {taskTitle}</CardTitle>
          <Badge variant="outline" className="text-sm">
            {completedCount}/{totalCount} completed
          </Badge>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-muted-foreground">Overall Progress</span>
            <span className="font-semibold">{overallProgress}%</span>
          </div>
          <Progress value={overallProgress} className="h-2" />
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px] pr-4">
          <div className="space-y-3">
            {subtasks.map((subtask, index) => (
              <div
                key={subtask.id}
                className="border rounded-lg p-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-1">{statusIcons[subtask.status]}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-mono text-gray-500">
                        #{index + 1}
                      </span>
                      <h4 className="font-medium text-sm flex-1 truncate">
                        {subtask.title}
                      </h4>
                      <Badge
                        className={`text-xs ${priorityColors[subtask.priority]}`}
                      >
                        {subtask.priority}
                      </Badge>
                      <Badge
                        className={`text-xs ${statusColors[subtask.status]}`}
                      >
                        {subtask.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    {subtask.description && (
                      <p className="text-xs text-muted-foreground mb-2 line-clamp-2">
                        {subtask.description}
                      </p>
                    )}
                    {subtask.status === 'in_progress' && subtask.progress > 0 && (
                      <div className="mt-2">
                        <Progress value={subtask.progress} className="h-1" />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        {inProgressCount > 0 && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-xs text-muted-foreground text-center">
              🚀 {inProgressCount} sub-task{inProgressCount > 1 ? 's' : ''} currently
              in progress
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

