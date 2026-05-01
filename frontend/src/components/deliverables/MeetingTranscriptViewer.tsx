'use client';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ReactMarkdown from 'react-markdown';
import { Download, Users } from 'lucide-react';

interface MeetingTranscriptViewerProps {
  data: string; // Markdown formatted meeting transcript
  taskId: string;
}

/**
 * MeetingTranscriptViewer
 * 
 * Displays AI team meeting transcripts with download functionality
 */
export function MeetingTranscriptViewer({ data, taskId }: MeetingTranscriptViewerProps) {
  const handleDownload = () => {
    const blob = new Blob([data], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meeting-transcript-${taskId}.md`;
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
            <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
              <Users className="h-3 w-3 mr-1" />
              AI Team Meeting
            </Badge>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Download Transcript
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

