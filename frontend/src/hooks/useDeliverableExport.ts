'use client';

import { useState, useCallback } from 'react';
import { deliverableApi } from '@/lib/api/deliverables';
import type { ExportFormat } from '@/types';

interface UseDeliverableExportOptions {
  onSuccess?: (format: string) => void;
  onError?: (error: Error) => void;
}

interface UseDeliverableExportReturn {
  exportDeliverable: (deliverableId: string, format: ExportFormat, title: string) => Promise<void>;
  isExporting: boolean;
  exportFormat: string | null;
  error: Error | null;
}

/**
 * 📥 useDeliverableExport Hook
 * 
 * Handles exporting deliverables in various formats with loading state and error handling.
 */
export function useDeliverableExport(
  options: UseDeliverableExportOptions = {}
): UseDeliverableExportReturn {
  const [isExporting, setIsExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const exportDeliverable = useCallback(
    async (deliverableId: string, format: ExportFormat, title: string) => {
      setIsExporting(true);
      setExportFormat(format);
      setError(null);

      try {
        // Generate filename from title
        const safeFilename = title
          .replace(/[^a-z0-9]/gi, '_')
          .toLowerCase()
          .substring(0, 50);
        
        const filename = `${safeFilename}.${getFileExtension(format)}`;

        // Download the file
        await deliverableApi.downloadFile(deliverableId, format, filename);

        // Call success callback if provided
        options.onSuccess?.(format);

      } catch (err) {
        const error = err instanceof Error ? err : new Error('Export failed');
        setError(error);
        options.onError?.(error);
        console.error('Export error:', error);
      } finally {
        setIsExporting(false);
        setExportFormat(null);
      }
    },
    [options]
  );

  return {
    exportDeliverable,
    isExporting,
    exportFormat,
    error,
  };
}

/**
 * 📁 Get file extension for export format
 */
function getFileExtension(format: ExportFormat): string {
  const extensions: Record<string, string> = {
    pdf: 'pdf',
    svg: 'svg',
    png: 'png',
    jpeg: 'jpg',
    html: 'html',
    markdown: 'md',
    json: 'json',
    csv: 'csv',
    pptx: 'pptx',
    docx: 'docx',
    xlsx: 'xlsx',
    zip: 'zip',
  };
  return extensions[format] || format;
}

export default useDeliverableExport;
