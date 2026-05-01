'use client';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ReactMarkdown from 'react-markdown';
import { Download, TrendingUp } from 'lucide-react';

interface AnalysisReportViewerProps {
  data: string; // Markdown formatted analysis report
  taskId: string;
}

/**
 * AnalysisReportViewer
 * 
 * Displays competitor analysis reports with download functionality
 */
export function AnalysisReportViewer({ data, taskId }: AnalysisReportViewerProps) {
  const handleDownload = () => {
    const blob = new Blob([data], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `competitor-analysis-${taskId}.md`;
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
            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
              <TrendingUp className="h-3 w-3 mr-1" />
              Competitor Analysis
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
        <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-ul:text-foreground prose-table:text-foreground">
          <ReactMarkdown>{data}</ReactMarkdown>
        </div>
      </CardContent>
    </Card>
  );
}

