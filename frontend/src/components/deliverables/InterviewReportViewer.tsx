'use client';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ReactMarkdown from 'react-markdown';
import { Download } from 'lucide-react';

interface InterviewReportViewerProps {
  data: string; // Markdown formatted interview report
  taskId: string;
}

/**
 * InterviewReportViewer
 * 
 * Displays AI interview results with download functionality
 */
export function InterviewReportViewer({ data, taskId }: InterviewReportViewerProps) {
  const handleDownload = () => {
    const blob = new Blob([data], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-report-${taskId}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
              🎤 AI Interview
            </Badge>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Download Report
          </Button>
        </div>
      </CardHeader>
      
      <CardContent>
        <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-ul:text-foreground">
          <ReactMarkdown>{data}</ReactMarkdown>
        </div>
      </CardContent>
    </Card>
  );
}

