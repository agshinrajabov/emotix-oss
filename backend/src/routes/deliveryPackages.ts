import { Router, Response, Request } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth';
import { deliveryPackageService } from '../services/DeliveryPackageService';
import { PDFService, PDFOrientation } from '../services/PDFService';
import { logger } from '../config/logger';
import { ErrorFormatter } from '../utils/errorHandling';
import crypto from 'crypto';
import { AppDataSource } from '../config/database';
import { TaskDeliveryPackage } from '../models/TaskDeliveryPackage';

const router = Router();

/**
 * GET /api/delivery-packages/public/:shareToken
 * Get a public shared report (NO AUTHENTICATION REQUIRED)
 */
router.get('/public/:shareToken', async (req: Request, res: Response) => {
  try {
    const { shareToken } = req.params;

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    // ✅ Include deliveredBy relation to get agent info
    const pkg = await packageRepo.findOne({
      where: { shareToken, isPublic: true },
      relations: ['deliveredBy'],
    });

    if (!pkg) {
      res.status(404).json({ error: 'Report not found or is no longer public' });
      return;
    }

    // Increment view count
    await packageRepo.increment({ id: pkg.id }, 'viewCount', 1);

    res.json({
      data: {
        id: pkg.id,
        title: pkg.title,
        executiveSummary: pkg.executiveSummary,
        methodology: pkg.methodology,
        artifacts: pkg.artifacts,
        keyFindings: pkg.keyFindings,
        insights: pkg.insights,
        recommendations: pkg.recommendations,
        nextSteps: pkg.nextSteps,
        customSections: pkg.customSections,
        layout: pkg.layout,
        reportType: pkg.reportType,
        status: pkg.status,
        tags: pkg.tags,
        createdAt: pkg.createdAt,
        updatedAt: pkg.updatedAt,
        sharedAt: pkg.sharedAt,
        // ✅ Add deliveredBy info for report header
        deliveredBy: pkg.deliveredBy ? {
          name: pkg.deliveredBy.name,
          role: pkg.deliveredBy.role,
        } : null,
        // 🚀 Deployment info for "View Live" button
        deploymentUrl: pkg.deploymentUrl || null,
        deploymentStatus: pkg.deploymentStatus || null,
        deploymentSubdomain: pkg.deploymentSubdomain || null,
      },
    });
  } catch (error) {
    logger.error('Get public package error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: 'Failed to load report' });
  }
});

/**
 * GET /api/delivery-packages/workspace/:workspaceId
 * Get all delivery packages for a workspace
 */
router.get('/workspace/:workspaceId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;

    const packages = await deliveryPackageService.getPackagesForWorkspace(workspaceId);

    // 🔧 FIX: Add deploymentUrl from project.websiteUrl fallback for each package
    // This handles the async timing where AutoDeployAction updates project after package creation
    const packagesWithDeployment = packages.map(pkg => ({
      ...pkg,
      deploymentUrl: pkg.deploymentUrl || (pkg.task?.project as any)?.websiteUrl || null,
      // Flatten quality scores from metadata JSONB to top-level for frontend
      qualityScore: (pkg as any).metadata?.qualityScore ?? null,
      qualityLevel: (pkg as any).metadata?.qualityLevel ?? null,
      qualityBreakdown: (pkg as any).metadata?.qualityBreakdown ?? null,
    }));

    res.json({
      data: packagesWithDeployment,
      count: packagesWithDeployment.length,
    });
  } catch (error) {
    logger.error('Get workspace packages error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/delivery-packages/workspace/:workspaceId/summaries
 * Lightweight listing - metadata only, no artifact content
 */
router.get('/workspace/:workspaceId/summaries', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;
    const summaries = await deliveryPackageService.getPackageSummariesForWorkspace(workspaceId);
    res.json({ data: summaries, count: summaries.length });
  } catch (error) {
    logger.error('Get workspace package summaries error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/delivery-packages/project/:projectId
 * Get all delivery packages for a project
 */
router.get('/project/:projectId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { projectId } = req.params;

    const packages = await deliveryPackageService.getPackagesForProject(projectId);

    res.json({
      data: packages,
      count: packages.length,
    });
  } catch (error) {
    logger.error('Get project packages error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/delivery-packages/backfill
 * Backfill existing packages with chapterArtifacts, appendixData, and quality scores.
 * Does NOT re-generate AI content — only recomputes metadata.
 * Optional body: { workspaceId?: string }
 */
router.post('/backfill', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.body as { workspaceId?: string };

    logger.info('🔄 Backfill requested', { userId: req.userId, workspaceId: workspaceId || 'all' });

    const result = await deliveryPackageService.backfillExistingPackages(workspaceId);

    res.json({
      data: result,
      message: `Backfill complete: ${result.updated} updated, ${result.skipped} skipped, ${result.failed} failed out of ${result.total} packages`,
    });
  } catch (error) {
    logger.error('Backfill error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/delivery-packages/:packageId
 * Get single delivery package with full details
 */
router.get('/:packageId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    const pkg = await deliveryPackageService.getPackageById(packageId);

    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    // Increment view count
    await deliveryPackageService.incrementViewCount(packageId);

    // 🔧 FIX: Fallback to project.websiteUrl if package.deploymentUrl is not set
    // This handles the async timing where AutoDeployAction updates project after package creation
    const responseData = {
      ...pkg,
      deploymentUrl: pkg.deploymentUrl || (pkg.task?.project as any)?.websiteUrl || null,
      qualityScore: (pkg as any).metadata?.qualityScore ?? null,
      qualityLevel: (pkg as any).metadata?.qualityLevel ?? null,
      qualityBreakdown: (pkg as any).metadata?.qualityBreakdown ?? null,
    };

    res.json({ data: responseData });
  } catch (error) {
    logger.error('Get package error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/delivery-packages/task/:taskId
 * Create/regenerate delivery package from task
 */
router.post('/task/:taskId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { taskId } = req.params;

    logger.info('📦 Manual package creation requested', { taskId, userId: req.userId });

    const pkg = await deliveryPackageService.createPackageFromTask(taskId);

    res.json({
      data: pkg,
      message: 'Delivery package created successfully',
    });
  } catch (error) {
    logger.error('Create package error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * PUT /api/delivery-packages/:packageId/regenerate
 * Regenerate package (re-run LLM analysis with latest deliverables)
 */
router.put('/:packageId/regenerate', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    logger.info('🔄 Package regeneration requested', { packageId, userId: req.userId });

    // ✅ CREDIT CHECK: Verify user has enough credits before regenerating
    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'task.project', 'task.project.workspace', 'task.project.workspace.owner'],
    });

    if (!pkg) {
      return res.status(404).json({ error: 'Package not found' });
    }

    // Verify access
    if (pkg.task.project.workspace.owner.id !== req.userId) {
      return res.status(403).json({ error: 'Unauthorized' });
    }

    const { CreditService } = await import('../services/CreditService');
    const userId = pkg.task.project.workspace.owner.id;

    // Estimate credits needed for report generation (report generation costs credits)
    const creditEstimate = await CreditService.estimateTaskCredits('comprehensive_report', userId);

    if (!creditEstimate.hasEnoughCredits) {
      logger.warn('💰 Insufficient credits for package regeneration', {
        packageId, userId,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });

      return res.status(402).json({
        error: 'Insufficient credits',
        message: `You need ${creditEstimate.estimatedCredits} credits to regenerate this report, but you only have ${Math.floor(creditEstimate.currentBalance)} credits.`,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
    }

    // 💰 Hold credits before regeneration (not just check)
    const holdResult = await CreditService.holdCredits({
      userId,
      amount: creditEstimate.estimatedCredits,
      reason: `Regenerate report: ${pkg.title}`,
      taskId: pkg.taskId,
    });

    if (!holdResult.success) {
      return res.status(402).json({
        error: 'Insufficient credits',
        message: holdResult.error || 'Could not reserve credits for report regeneration.',
      });
    }

    try {
      const regeneratedPkg = await deliveryPackageService.updatePackage(packageId);

      // 💰 Release held credits (regeneration succeeded)
      if (holdResult.transactionId) {
        await CreditService.releaseCredits(holdResult.transactionId);
      }

      logger.info('✅ Package regenerated', { packageId, creditsCharged: creditEstimate.estimatedCredits });

      return res.json({
        data: regeneratedPkg,
        message: 'Package regenerated successfully',
      });
    } catch (regenError) {
      // 💰 Refund held credits on failure
      if (holdResult.transactionId) {
        try {
          await CreditService.refundCredits(holdResult.transactionId, 'Package regeneration failed');
        } catch (refundErr) {
          logger.error('💰 Failed to refund package regen credits', { error: refundErr });
        }
      }
      throw regenError;
    }
  } catch (error) {
    logger.error('Regenerate package error', ErrorFormatter.toLogFormat(error));
    return res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/delivery-packages/:packageId/download
 * Track download (increment counter)
 */
router.post('/:packageId/download', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    await deliveryPackageService.incrementDownloadCount(packageId);

    res.json({ success: true });
  } catch (error) {
    logger.error('Track download error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * Delete a delivery package
 */
router.delete('/:packageId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    await deliveryPackageService.deletePackage(packageId);

    res.json({ success: true, message: 'Report deleted successfully' });
  } catch (error) {
    logger.error('Delete package error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/delivery-packages/:packageId/share
 * Toggle public sharing for a report
 */
router.post('/:packageId/share', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;
    const { enable } = req.body as { enable?: boolean };

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await packageRepo.findOne({ where: { id: packageId } });

    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    // If enabling sharing
    if (enable !== false) {
      // Generate a new share token if not exists
      if (!pkg.shareToken) {
        pkg.shareToken = crypto.randomBytes(32).toString('hex');
      }
      pkg.isPublic = true;
      pkg.sharedAt = new Date();
      
      await packageRepo.save(pkg);

      logger.info('Report shared publicly', {
        packageId,
        shareToken: pkg.shareToken,
        userId: req.userId,
      });

      res.json({
        data: {
          shareToken: pkg.shareToken,
          shareUrl: `/share/${pkg.shareToken}`,
          isPublic: true,
          sharedAt: pkg.sharedAt,
        },
        message: 'Report is now publicly accessible',
      });
    } else {
      // Disable sharing
      pkg.isPublic = false;
      await packageRepo.save(pkg);

      logger.info('Report sharing disabled', {
        packageId,
        userId: req.userId,
      });

      res.json({
        data: {
          isPublic: false,
        },
        message: 'Report is no longer publicly accessible',
      });
    }
  } catch (error) {
    logger.error('Share package error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: 'Failed to update sharing settings' });
  }
});

/**
 * GET /api/delivery-packages/:packageId/share-status
 * Get sharing status for a report
 */
router.get('/:packageId/share-status', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await packageRepo.findOne({ 
      where: { id: packageId },
      select: ['id', 'isPublic', 'shareToken', 'sharedAt'],
    });

    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    res.json({
      data: {
        isPublic: pkg.isPublic,
        shareToken: pkg.isPublic ? pkg.shareToken : null,
        shareUrl: pkg.isPublic ? `/share/${pkg.shareToken}` : null,
        sharedAt: pkg.sharedAt,
      },
    });
  } catch (error) {
    logger.error('Get share status error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: 'Failed to get sharing status' });
  }
});

/**
 * POST /api/delivery-packages/:packageId/export-pdf
 * Export delivery package as professional PDF
 */
router.post('/:packageId/export-pdf', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;
    const { orientation = 'portrait' } = req.body as { orientation?: PDFOrientation };

    logger.info('Exporting delivery package as PDF', {
      userId: req.userId,
      packageId,
      orientation,
    });

    // Validate orientation
    if (orientation !== 'portrait' && orientation !== 'landscape') {
      res.status(400).json({ 
        error: 'Invalid orientation', 
        details: 'Orientation must be "portrait" or "landscape"' 
      });
      return;
    }

    // Get the package
    const pkg = await deliveryPackageService.getPackageById(packageId);
    
    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    // Build professional HTML for PDF
    const htmlContent = buildProfessionalPDFHTML(pkg, orientation);

    // Generate PDF using optimized report generator
    const pdfBuffer = await PDFService.generateReportPDF(htmlContent, orientation);

    // Track download
    await deliveryPackageService.incrementDownloadCount(packageId);

    // Set response headers
    const filename = `${pkg.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_report_${orientation}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    logger.info('PDF exported successfully', {
      packageId,
      orientation,
      fileSize: pdfBuffer.length,
      filename,
    });

    res.send(pdfBuffer);
  } catch (error) {
    logger.error('PDF export failed', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: 'Failed to export PDF' });
  }
});

/**
 * Build professional HTML for PDF export
 */
function buildProfessionalPDFHTML(pkg: any, orientation: PDFOrientation): string {
  const isLandscape = orientation === 'landscape';
  
  // Format date
  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Helper to try parsing JSON from string
  const tryParseJSON = (value: any): any => {
    if (typeof value !== 'string') return value;
    // Check if it looks like JSON array or object
    const trimmed = value.trim();
    if ((trimmed.startsWith('[') && trimmed.endsWith(']')) || 
        (trimmed.startsWith('{') && trimmed.endsWith('}'))) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }
    // Check for "Label: [...]" or "Label: {...}" pattern
    const match = trimmed.match(/^[^:]+:\s*(\[[\s\S]*\]|\{[\s\S]*\})$/);
    if (match) {
      try {
        return JSON.parse(match[1]);
      } catch {
        return value;
      }
    }
    return value;
  };

  // Helper to extract srcdoc content from iframes (iframes don't render in PDF)
  const extractIframeSrcDoc = (html: string): string => {
    if (!html || typeof html !== 'string') return html;
    
    // Find iframe with srcdoc attribute
    const iframeMatch = html.match(/<iframe[^>]+srcdoc="([^"]+)"[^>]*>/i);
    if (iframeMatch && iframeMatch[1]) {
      // Decode HTML entities in srcdoc
      let srcDoc = iframeMatch[1]
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&#x27;/g, "'");
      return srcDoc;
    }
    
    // Also try with escaped srcdoc (common in JSON)
    const escapedMatch = html.match(/<iframe[^>]+srcdoc=\\?"([^"\\]+(?:\\.[^"\\]*)*)\\?"[^>]*>/i);
    if (escapedMatch && escapedMatch[1]) {
      let srcDoc = escapedMatch[1]
        .replace(/\\"/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"');
      return srcDoc;
    }
    
    return html;
  };
  
  // Helper to extract usable HTML content (handles iframes, nested content, etc.)
  const extractHTMLContent = (content: any): string | null => {
    if (!content) return null;
    
    // Get raw HTML
    let html = '';
    if (typeof content === 'string') {
      html = content;
    } else if (content.formats?.html) {
      html = content.formats.html;
    } else if (content.html) {
      html = content.html;
    }
    
    if (!html) return null;
    
    // Extract iframe srcdoc if present
    html = extractIframeSrcDoc(html);
    
    return html;
  };

  // Helper to extract SVG content from various formats
  const extractSVG = (content: any): string | null => {
    if (!content) return null;
    
    // Handle iframe content first
    let contentToProcess = content;
    if (typeof content === 'string' && content.includes('<iframe')) {
      contentToProcess = extractIframeSrcDoc(content);
    } else if (content?.formats?.html && content.formats.html.includes('<iframe')) {
      contentToProcess = { ...content, formats: { ...content.formats, html: extractIframeSrcDoc(content.formats.html) } };
    }
    
    // Direct SVG string
    if (typeof contentToProcess === 'string') {
      // Remove XML declaration if present
      const cleanedContent = contentToProcess.replace(/<\?xml[^?]*\?>/gi, '').trim();
      const svgMatch = cleanedContent.match(/<svg[\s\S]*<\/svg>/i);
      if (svgMatch) {
        // Clean up the SVG - remove problematic attributes and normalize
        let svg = svgMatch[0];
        // Ensure SVG has proper namespace
        if (!svg.includes('xmlns=')) {
          svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        }
        return svg;
      }
    }
    
    // Object with svg property
    if (contentToProcess.svg) {
      return extractSVG(contentToProcess.svg);
    }
    
    // Object with formats.svg
    if (contentToProcess.formats?.svg) {
      return extractSVG(contentToProcess.formats.svg);
    }
    
    // Object with html that contains SVG
    if (contentToProcess.html) {
      return extractSVG(contentToProcess.html);
    }
    
    if (contentToProcess.formats?.html) {
      return extractSVG(contentToProcess.formats.html);
    }
    
    // Check if content itself is an object with string values that might contain SVG
    if (typeof contentToProcess === 'object' && contentToProcess !== null) {
      for (const val of Object.values(contentToProcess)) {
        if (typeof val === 'string' && val.includes('<svg')) {
          return extractSVG(val);
        }
      }
    }
    
    return null;
  };

  // Helper to escape HTML
  const escapeHtml = (text: string): string => {
    if (!text || typeof text !== 'string') return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  };

  // Build sections HTML
  let sectionsHTML = '';
  
  // Track rendered sections to avoid duplicates
  const renderedSections = new Set<string>();
  
  // Collect all SVGs for the artifacts section - deduplicate by content hash
  const collectedSVGs: { title: string; svg: string; description?: string }[] = [];
  const seenSVGHashes = new Set<string>();
  
  // Helper to get a hash/signature of SVG content for deduplication
  const getSVGHash = (svg: string): string => {
    // Use first 200 chars of the SVG (after removing whitespace) as a signature
    return svg.replace(/\s+/g, '').substring(0, 200);
  };
  
  // Helper to collect SVG and mark as rendered
  const collectSVG = (title: string, content: any, description?: string): boolean => {
    const svg = extractSVG(content);
    if (svg) {
      const hash = getSVGHash(svg);
      // Avoid duplicates by checking SVG content, not just title
      if (!seenSVGHashes.has(hash)) {
        seenSVGHashes.add(hash);
        collectedSVGs.push({ title, svg, description });
      }
      return true;
    }
    return false;
  };
  
  // ✅ Determine if this is UI Design or Wireframe report FIRST
  const isUIDesignReport = pkg.reportType === 'ui_design';
  const designTypeLabel = isUIDesignReport ? 'UI Design' : 'Wireframe';
  
  // ✅ Dynamic report type label based on actual report type
  const getReportTypeLabel = (reportType: string): string => {
    const labels: Record<string, string> = {
      'ui_design': 'UI Design Report',
      'wireframe': 'Wireframe Report',
      'landing_page': 'Landing Page Report',
      'user_interview': 'User Interview Report',
      'competitor_analysis': 'Competitor Analysis Report',
      'journey_map': 'Journey Map Report',
      'erd': 'Database Design Report',
      'professional_document': 'Professional Document',
      'comprehensive_report': 'Comprehensive Report',
      'survey': 'Survey Report',
      'usability_test': 'Usability Test Report',
      'research': 'Research Report',
      'pitch_deck': 'Pitch Deck',
      'slide_deck': 'Presentation',
    };
    return labels[reportType] || (reportType ? reportType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) + ' Report' : 'Research Report');
  };
  const reportTypeLabel = getReportTypeLabel(pkg.reportType);
  
  // First pass: Collect visual content from all sources to deduplicate
  // From artifacts - ✅ Fix titles based on report type
  if (pkg.artifacts && pkg.artifacts.length > 0) {
    pkg.artifacts.forEach((artifact: any, index: number) => {
      // ✅ Special handling for Landing Pages / Websites
      // Do NOT try to extract SVG/HTML from these, as we stripped it
      if (artifact.type === 'landing_page' || artifact.type === 'website') {
        return; // specific rendering logic happens later in sections loop
      }

      // ✅ Replace "Wireframe" with correct label based on report type
      let title = artifact.title || artifact.type || 'Visualization';
      if (title.toLowerCase().includes('wireframe') && isUIDesignReport) {
        title = title.replace(/wireframe/gi, 'UI Design');
      }
      if (title.toLowerCase() === 'wireframe' || title.toLowerCase() === 'ui_design') {
        title = `${designTypeLabel} ${index + 1}`;
      }
      
      // First try SVG
      const collected = collectSVG(title, artifact.content, artifact.description);
      
      // If no SVG found, try to get HTML content directly (handles iframes with srcdoc)
      if (!collected && artifact.content) {
        let htmlContent = extractHTMLContent(artifact.content);
        if (htmlContent && typeof htmlContent === 'string') {
          // Add as HTML artifact
          const hash = htmlContent.substring(0, 200).replace(/\s+/g, '');
          if (!seenSVGHashes.has(hash)) {
            seenSVGHashes.add(hash);
            collectedSVGs.push({ 
              title, 
              svg: htmlContent, // Using svg field for HTML too (both render as innerHTML)
              description: artifact.description
            });
          }
        }
      }
    });
  }
  
  // From custom sections (pre-scan to collect SVGs)
  // ✅ Special handling for wireframeDesigns array (contains multiple designs)
  if (pkg.customSections?.wireframeDesigns && Array.isArray(pkg.customSections.wireframeDesigns)) {
    let designsToProcess = pkg.customSections.wireframeDesigns;
    
    // ✅ Check if task requires multiple screens
    const taskTitle = (pkg.title || '').toLowerCase();
    const multiScreenKeywords = ['screens', 'pages', 'flow', 'flows', 'journey', 'multiple', 'all screens'];
    const requiresMultipleScreens = multiScreenKeywords.some(kw => taskTitle.includes(kw));
    
    // ✅ If single-screen task with multiple designs, show only the latest
    if (!requiresMultipleScreens && designsToProcess.length > 1) {
      // Sort by creation if available, otherwise take the last one
      designsToProcess = [designsToProcess[designsToProcess.length - 1]];
    }
    
    designsToProcess.forEach((design: any, index: number) => {
      const svg = extractSVG(design.svgContent || design.svg || design);
      if (svg) {
        // ✅ Use proper title based on report type
        const screenName = design.screenName || design.pageName || design.title || `Screen ${index + 1}`;
        const title = `${designTypeLabel} - ${screenName}`;
        collectSVG(title, svg, design.deviceType ? `${design.deviceType} design` : undefined);
      }
    });
    // Mark wireframeDesigns as processed
    renderedSections.add('wireframedesigns');
  }
  
  if (pkg.customSections) {
    Object.entries(pkg.customSections).forEach(([key, rawValue]: [string, any]) => {
      // Skip wireframeDesigns - already processed above
      if (key.toLowerCase() === 'wireframedesigns') return;
      
      const svg = extractSVG(rawValue);
      if (svg) {
        // ✅ Use correct label based on report type for wireframe/UI design SVGs
        let sectionTitle = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
        if (key.toLowerCase().includes('wireframe') || key.toLowerCase().includes('design')) {
          sectionTitle = designTypeLabel;
        }
        collectSVG(sectionTitle, rawValue);
        // Mark this section as already processed
        renderedSections.add(key.toLowerCase().trim());
      }
    });
  }
  
  // ✅ Explicitly add Deployment / Live Site section for Landing Pages
  // This replaces the raw HTML content we skipped above
  const landingPageArtifact = pkg.artifacts?.find((a: any) => a.type === 'landing_page' || a.type === 'website');
  if (landingPageArtifact || pkg.deploymentUrl) {
    const deployUrl = pkg.deploymentUrl || (landingPageArtifact?.content as any)?.metadata?.deploymentUrl;
    
    if (deployUrl) {
       sectionsHTML += `
        <section class="section deployment-section">
          <h2 class="section-title">
            <span class="section-icon">🚀</span>
            Live Website
          </h2>
          <div class="deployment-card" style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 20px; border-radius: 8px; text-align: center; margin-bottom: 30px;">
            <h3 style="margin-top: 0; color: #166534;">Website Deployed Successfully</h3>
            <p style="color: #15803d; margin-bottom: 20px;">The landing page has been generated and deployed to a live environment.</p>
            <a href="${deployUrl}" target="_blank" style="display: inline-block; background: #22c55e; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold;">View Live Website</a>
            <p style="margin-top: 15px; font-size: 12px; color: #86efac;">${deployUrl}</p>
          </div>
        </section>
      `;
       // Mark website/landing page as rendered
       renderedSections.add('website');
       renderedSections.add('landing_page');
    }
  }

  // Executive Summary
  if (pkg.executiveSummary) {
    sectionsHTML += `
      <section class="section executive-summary">
        <h2 class="section-title">
          <span class="section-icon">&#9733;</span>
          Executive Summary
        </h2>
        <div class="summary-content">
          <p>${pkg.executiveSummary}</p>
        </div>
      </section>
    `;
  }

  // Key Findings - ✅ Simplified rendering to avoid PDF layout issues
  if (pkg.keyFindings && pkg.keyFindings.length > 0) {
    sectionsHTML += `
      <section class="section">
        <h2 class="section-title">
          <span class="section-icon">&#128161;</span>
          Key Findings
        </h2>
        <ol class="simple-list">
          ${pkg.keyFindings.map((finding: any) => {
            const text = typeof finding === 'string' ? finding : (finding.title || finding.description || String(finding));
            return `<li>${escapeHtml(text)}</li>`;
          }).join('')}
        </ol>
      </section>
    `;
  }

  // Recommendations - ✅ Simplified rendering to avoid PDF layout issues
  if (pkg.recommendations && pkg.recommendations.length > 0) {
    sectionsHTML += `
      <section class="section">
        <h2 class="section-title">
          <span class="section-icon">&#10003;</span>
          Recommendations
        </h2>
        <ol class="simple-list">
          ${pkg.recommendations.map((rec: any) => {
            const text = typeof rec === 'string' ? rec : (rec.title || rec.description || String(rec));
            return `<li>${escapeHtml(text)}</li>`;
          }).join('')}
        </ol>
      </section>
    `;
  }

  // Custom Sections - Render arrays and objects properly
  if (pkg.customSections) {
    Object.entries(pkg.customSections).forEach(([key, rawValue]: [string, any]) => {
      const sectionTitle = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
      const normalizedKey = key.toLowerCase().trim();
      
      // ✅ Skip design-related sections and internal metadata - handled separately or not for PDF
      const skipSections = [
        'wireframedesigns', 'wireframesvg', 'wireframemetadata',
        'pagename', 'devicetype', 'components', 'layoutdescription', 'designcount',
        'qualitygate', 'humanreview', 'improvements', 'strengths' // Internal validation data
      ];
      if (skipSections.includes(normalizedKey)) return;
      
      // Skip if already rendered (including SVG sections that were pre-collected)
      if (renderedSections.has(normalizedKey)) return;
      
      // Check if this contains SVG - if so, it was already collected in pre-scan, skip it
      if (extractSVG(rawValue)) {
        renderedSections.add(normalizedKey);
        return;
      }
      
      // Try to parse JSON strings
      const value = tryParseJSON(rawValue);
      
      if (Array.isArray(value) && value.length > 0) {
        // Check if it's timeline/journey data with specific fields
        const firstItem = value[0];
        if (firstItem && typeof firstItem === 'object') {
          // Timeline data (point, score, emotion)
          if ('point' in firstItem && 'score' in firstItem) {
            renderedSections.add(normalizedKey);
            sectionsHTML += `
              <section class="section">
                <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Point</th>
                      <th>Score</th>
                      <th>Emotion</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${value.map((item: any) => `
                      <tr>
                        <td>${escapeHtml(String(item.point || ''))}</td>
                        <td><span class="score-badge">${item.score || 0}/10</span></td>
                        <td>${escapeHtml(String(item.emotion || ''))}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </section>
            `;
            return;
          }
          // Stage/Journey data (stage, duration, sentiment)
          if ('stage' in firstItem && 'duration' in firstItem) {
            renderedSections.add(normalizedKey);
            sectionsHTML += `
              <section class="section">
                <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Duration</th>
                      <th>Sentiment</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${value.map((item: any) => `
                      <tr>
                        <td>${escapeHtml(String(item.stage || ''))}</td>
                        <td>${escapeHtml(String(item.duration || ''))}</td>
                        <td>${escapeHtml(String(item.sentiment || ''))}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </section>
            `;
            return;
          }
          // Generic object array - render as table
          const keys = Object.keys(firstItem);
          renderedSections.add(normalizedKey);
          sectionsHTML += `
            <section class="section">
              <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
              <table class="data-table">
                <thead>
                  <tr>
                    ${keys.map(k => `<th>${escapeHtml(k.replace(/([A-Z])/g, ' $1').trim())}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${value.map((item: any) => `
                    <tr>
                      ${keys.map(k => `<td>${escapeHtml(String(item[k] || ''))}</td>`).join('')}
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </section>
          `;
          return;
        }
        // Simple string array
        renderedSections.add(normalizedKey);
        sectionsHTML += `
          <section class="section">
            <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
            <ul class="custom-list">
              ${value.map((item: any) => `<li>${escapeHtml(String(item))}</li>`).join('')}
            </ul>
          </section>
        `;
        return;
      }
      
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        // Object - render as key-value pairs
        renderedSections.add(normalizedKey);
        sectionsHTML += `
          <section class="section">
            <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
            <div class="custom-section-content">
              ${Object.entries(value).map(([k, rawV]: [string, any]) => {
                const displayKey = k.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
                const v = tryParseJSON(rawV);
                let displayValue = '';
                
                // Check if it's an array that should be rendered as a table
                if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
                  // This is structured data - render as inline table
                  const firstItem = v[0];
                  if ('point' in firstItem || 'stage' in firstItem) {
                    // This should be rendered separately, skip here
                    return '';
                  }
                  displayValue = v.map(item => typeof item === 'object' ? (item.title || item.name || item.label || Object.values(item).join(', ')) : String(item)).join('; ');
                } else if (Array.isArray(v)) {
                  displayValue = v.map(item => typeof item === 'object' ? (item.title || item.name || item.label || JSON.stringify(item)) : String(item)).join(', ');
                } else if (typeof v === 'object' && v !== null) {
                  displayValue = Object.entries(v).map(([ik, iv]) => `${ik}: ${iv}`).join(', ');
                } else {
                  displayValue = String(v);
                }
                return `
                  <div class="custom-item">
                    <strong>${escapeHtml(displayKey)}:</strong>
                    <span>${escapeHtml(displayValue)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        `;
        return;
      }
      
      if (typeof rawValue === 'string' && rawValue) {
        // Check if it's a string that looks like JSON array for timeline/stages
        const parsed = tryParseJSON(rawValue);
        if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object') {
          const firstItem = parsed[0];
          // Timeline data
          if ('point' in firstItem && 'score' in firstItem) {
            renderedSections.add(normalizedKey);
            sectionsHTML += `
              <section class="section">
                <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Point</th>
                      <th>Score</th>
                      <th>Emotion</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${parsed.map((item: any) => `
                      <tr>
                        <td>${escapeHtml(String(item.point || ''))}</td>
                        <td><span class="score-badge">${item.score || 0}/10</span></td>
                        <td>${escapeHtml(String(item.emotion || ''))}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </section>
            `;
            return;
          }
          // Stage data
          if ('stage' in firstItem && 'duration' in firstItem) {
            renderedSections.add(normalizedKey);
            sectionsHTML += `
              <section class="section">
                <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Stage</th>
                      <th>Duration</th>
                      <th>Sentiment</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${parsed.map((item: any) => `
                      <tr>
                        <td>${escapeHtml(String(item.stage || ''))}</td>
                        <td>${escapeHtml(String(item.duration || ''))}</td>
                        <td>${escapeHtml(String(item.sentiment || ''))}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </section>
            `;
            return;
          }
        }
        
        // Simple string value
        renderedSections.add(normalizedKey);
        sectionsHTML += `
          <section class="section">
            <h2 class="section-title">${escapeHtml(sectionTitle)}</h2>
            <p>${escapeHtml(rawValue)}</p>
          </section>
        `;
      }
    });
  }

  // Handle special structured fields that might be at root level
  // Emotional Curve / Timeline
  if ((pkg.emotionalCurve || pkg.timeline) && !renderedSections.has('emotionalcurve') && !renderedSections.has('timeline')) {
    const timelineData = tryParseJSON(pkg.emotionalCurve || pkg.timeline);
    if (Array.isArray(timelineData) && timelineData.length > 0) {
      renderedSections.add('emotionalcurve');
      sectionsHTML += `
        <section class="section">
          <h2 class="section-title">Emotional Curve</h2>
          <table class="data-table">
            <thead>
              <tr>
                <th>Point</th>
                <th>Score</th>
                <th>Emotion</th>
              </tr>
            </thead>
            <tbody>
              ${timelineData.map((item: any) => `
                <tr>
                  <td>${escapeHtml(String(item.point || item.stage || ''))}</td>
                  <td><span class="score-badge">${item.score || 0}/10</span></td>
                  <td>${escapeHtml(String(item.emotion || item.sentiment || ''))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `;
    }
  }

  // Journey Overview / Stages
  if ((pkg.journeyOverview || pkg.stages) && !renderedSections.has('journeyoverview') && !renderedSections.has('stages')) {
    const stagesData = tryParseJSON(pkg.journeyOverview || pkg.stages);
    if (Array.isArray(stagesData) && stagesData.length > 0) {
      renderedSections.add('journeyoverview');
      sectionsHTML += `
        <section class="section">
          <h2 class="section-title">Journey Overview</h2>
          <table class="data-table">
            <thead>
              <tr>
                <th>Stage</th>
                <th>Duration</th>
                <th>Sentiment</th>
              </tr>
            </thead>
            <tbody>
              ${stagesData.map((item: any) => `
                <tr>
                  <td>${escapeHtml(String(item.stage || item.name || ''))}</td>
                  <td>${escapeHtml(String(item.duration || ''))}</td>
                  <td>${escapeHtml(String(item.sentiment || ''))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </section>
      `;
    }
  }

  // Methodology - ✅ Improved styling with proper markdown parsing
  if (pkg.methodology && !renderedSections.has('methodology')) {
    renderedSections.add('methodology');
    
    // Simple markdown to HTML conversion for methodology
    const formatMethodology = (text: string): string => {
      let formatted = escapeHtml(text);
      // Convert ### headers
      formatted = formatted.replace(/^### (.+)$/gm, '<h4 class="method-subheading">$1</h4>');
      // Convert **bold**
      formatted = formatted.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      // Convert numbered lists (1. 2. 3.)
      formatted = formatted.replace(/^(\d+)\.\s+(.+)$/gm, '<li class="method-step"><span class="step-number">$1</span>$2</li>');
      // Convert bullet points (- item)
      formatted = formatted.replace(/^-\s+(.+)$/gm, '<li class="method-bullet">$1</li>');
      // Wrap consecutive li elements in ul
      formatted = formatted.replace(/((?:<li[^>]*>.*?<\/li>\s*)+)/g, '<ul class="method-list">$1</ul>');
      // Convert line breaks to paragraphs
      const paragraphs = formatted.split(/\n\n+/);
      formatted = paragraphs.map(p => p.trim()).filter(p => p && !p.startsWith('<')).map(p => `<p>${p}</p>`).join('') + 
                 paragraphs.filter(p => p.startsWith('<')).join('');
      return formatted || `<p>${escapeHtml(text)}</p>`;
    };
    
    sectionsHTML += `
      <section class="section methodology">
        <h2 class="section-title">
          <span class="section-icon">&#128218;</span>
          Methodology
        </h2>
        <div class="methodology-content">
          ${formatMethodology(pkg.methodology)}
        </div>
      </section>
    `;
  }
  
  // Build artifacts HTML from collected SVGs
  // ✅ Use correct section title based on report type
  const artifactsSectionTitle = isUIDesignReport 
    ? 'UI Design Visualizations' 
    : (pkg.reportType === 'wireframe' ? 'Wireframe Visualizations' : 'Research Artifacts &amp; Visualizations');
  
  let artifactsHTML = '';
  if (collectedSVGs.length > 0) {
    artifactsHTML = `
      <section class="section artifacts-section">
        <h2 class="section-title">${artifactsSectionTitle}</h2>
        <div class="artifacts-container">
          ${collectedSVGs.map(({ title, svg, description }) => `
            <div class="artifact-card">
              <h3 class="artifact-title">${escapeHtml(title)}</h3>
              ${description ? `<p class="artifact-description">${escapeHtml(description)}</p>` : ''}
              <div class="artifact-visual">
                ${svg}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pkg.title)} - ${reportTypeLabel}</title>
  <style>
    /* Use system fonts for reliable PDF rendering */
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10pt;
      line-height: 1.5;
      color: #1f2937;
      background: #ffffff;
      -webkit-font-smoothing: antialiased;
      letter-spacing: 0;
      word-spacing: normal;
    }
    
    /* Prevent word/letter breaking issues */
    * {
      letter-spacing: 0 !important;
      word-spacing: normal !important;
      text-rendering: geometricPrecision;
    }
    
    p, h1, h2, h3, h4, h5, h6, li, td, th, span, div {
      word-wrap: break-word;
      overflow-wrap: break-word;
      hyphens: none;
      -webkit-hyphens: none;
      -moz-hyphens: none;
      white-space: normal;
    }
    
    .report-container {
      max-width: 100%;
      margin: 0 auto;
      padding: 0;
    }
    
    /* Header */
    .report-header {
      background: linear-gradient(135deg, #6172f3 0%, #8b5cf6 100%);
      color: white;
      padding: ${isLandscape ? '24px 32px' : '32px 24px'};
      margin-bottom: 24px;
      position: relative;
      overflow: hidden;
    }
    
    .report-header::before {
      content: '';
      position: absolute;
      top: 0;
      right: 0;
      width: 150px;
      height: 150px;
      background: rgba(255,255,255,0.1);
      border-radius: 50%;
      transform: translate(50%, -50%);
    }
    
    .header-content {
      position: relative;
      z-index: 1;
    }
    
    .report-type {
      font-size: 9pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1px;
      opacity: 0.9;
      margin-bottom: 8px;
    }
    
    .report-title {
      font-size: ${isLandscape ? '22pt' : '20pt'};
      font-weight: 700;
      margin-bottom: 12px;
      line-height: 1.2;
    }
    
    .report-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      font-size: 9pt;
      opacity: 0.9;
    }
    
    .meta-item {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    
    .status-badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      background: rgba(255,255,255,0.2);
      border-radius: 12px;
      font-size: 8pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    
    /* Sections */
    .section {
      margin-bottom: 24px;
      page-break-inside: avoid;
    }
    
    .section-title {
      font-size: 14pt;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 12px;
      padding-bottom: 6px;
      border-bottom: 2px solid #6172f3;
    }
    
    .section-icon {
      font-size: 14pt;
      margin-right: 6px;
    }
    
    /* Executive Summary */
    .executive-summary .summary-content {
      background: #f8f9ff;
      border-left: 3px solid #6172f3;
      padding: 16px 20px;
      border-radius: 0 6px 6px 0;
      font-size: 10pt;
      line-height: 1.6;
    }
    
    /* Simple Lists - for Key Findings & Recommendations */
    .simple-list {
      margin: 0;
      padding-left: 24px;
      list-style-type: decimal;
    }
    
    .simple-list li {
      font-size: 10pt;
      line-height: 1.6;
      color: #1f2937;
      margin-bottom: 8px;
      padding-left: 8px;
    }
    
    /* Key Findings (legacy - keeping for backwards compatibility) */
    .findings-grid {
      display: grid;
      grid-template-columns: ${isLandscape ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)'};
      gap: 12px;
    }
    
    .finding-card {
      display: flex;
      gap: 10px;
      padding: 12px;
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
    }
    
    .finding-number {
      width: 28px;
      height: 28px;
      background: #6172f3;
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 12pt;
      flex-shrink: 0;
    }
    
    .finding-content {
      flex: 1;
    }
    
    .finding-title {
      font-size: 11pt;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 4px;
    }
    
    .finding-description {
      font-size: 10pt;
      color: #6b7280;
      margin-bottom: 8px;
    }
    
    .finding-impact {
      font-size: 9pt;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 4px;
    }
    
    .finding-impact.high { background: #fee2e2; color: #991b1b; }
    .finding-impact.medium { background: #fef3c7; color: #92400e; }
    .finding-impact.low { background: #dcfce7; color: #166534; }
    
    /* Recommendations */
    .recommendations-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    
    .recommendation-item {
      display: flex;
      gap: 12px;
      padding: 16px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 8px;
    }
    
    .recommendation-number {
      width: 24px;
      height: 24px;
      background: #16a34a;
      color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      font-size: 11pt;
      flex-shrink: 0;
    }
    
    .recommendation-content h4 {
      font-size: 11pt;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 4px;
    }
    
    .recommendation-content p {
      font-size: 10pt;
      color: #6b7280;
    }
    
    .priority-badge {
      font-size: 8pt;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    
    .priority-badge.high { background: #fee2e2; color: #991b1b; }
    .priority-badge.medium { background: #fef3c7; color: #92400e; }
    .priority-badge.low { background: #e0f2fe; color: #0c4a6e; }
    
    /* Custom Sections */
    .custom-section-content {
      background: #f9fafb;
      padding: 16px;
      border-radius: 8px;
    }
    
    .custom-item {
      padding: 8px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    
    .custom-item:last-child {
      border-bottom: none;
    }
    
    .custom-list {
      list-style: none;
      padding: 0;
    }
    
    .custom-list li {
      padding: 8px 0 8px 24px;
      position: relative;
    }
    
    .custom-list li::before {
      content: '\\2022';
      color: #6172f3;
      font-weight: bold;
      position: absolute;
      left: 0;
    }
    
    /* Data Tables */
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 12px;
      font-size: 9pt;
    }
    
    .data-table th,
    .data-table td {
      padding: 10px 12px;
      text-align: left;
      border: 1px solid #e5e7eb;
    }
    
    .data-table th {
      background: #f3f4f6;
      font-weight: 600;
      color: #374151;
      text-transform: capitalize;
    }
    
    .data-table tr:nth-child(even) {
      background: #f9fafb;
    }
    
    .score-badge {
      display: inline-block;
      padding: 2px 8px;
      background: #6172f3;
      color: white;
      border-radius: 12px;
      font-size: 9pt;
      font-weight: 600;
    }
    
    /* Methodology - Improved styling */
    .methodology-content {
      background: #f8fafc;
      padding: 20px 24px;
      border-radius: 8px;
      border-left: 4px solid #6172f3;
    }
    
    .methodology-content p {
      color: #475569;
      margin-bottom: 12px;
      line-height: 1.7;
    }
    
    .methodology-content p:last-child {
      margin-bottom: 0;
    }
    
    .method-subheading {
      font-size: 11pt;
      font-weight: 600;
      color: #1e293b;
      margin: 16px 0 8px 0;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
    }
    
    .methodology-content .method-list {
      list-style: none;
      padding: 0;
      margin: 12px 0;
    }
    
    .methodology-content .method-step {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 10px 0;
      border-bottom: 1px solid #e2e8f0;
    }
    
    .methodology-content .method-step:last-child {
      border-bottom: none;
    }
    
    .methodology-content .step-number {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      background: #6172f3;
      color: white;
      border-radius: 50%;
      font-size: 10pt;
      font-weight: 600;
      flex-shrink: 0;
    }
    
    .methodology-content .method-bullet {
      padding: 6px 0 6px 16px;
      position: relative;
    }
    
    .methodology-content .method-bullet::before {
      content: '•';
      position: absolute;
      left: 0;
      color: #6172f3;
      font-weight: bold;
    }
    
    /* Related Deliverables */
    .related-deliverables {
      margin-top: 24px;
    }
    
    .deliverables-grid {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    
    .deliverable-card {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      padding: 16px;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
    }
    
    .deliverable-number {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      background: #e0e7ff;
      color: #4f46e5;
      border-radius: 8px;
      font-size: 12pt;
      font-weight: 600;
      flex-shrink: 0;
    }
    
    .deliverable-info {
      flex: 1;
    }
    
    .deliverable-title {
      font-size: 11pt;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 4px;
    }
    
    .deliverable-type {
      font-size: 9pt;
      color: #6b7280;
      text-transform: capitalize;
    }
    
    .deliverable-summary {
      font-size: 9pt;
      color: #4b5563;
      margin-top: 8px;
      line-height: 1.5;
    }
    
    /* Artifacts Section */
    .artifacts-section {
      page-break-before: always;
    }
    
    .artifacts-container {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    
    .artifact-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 20px;
      page-break-inside: avoid;
    }
    
    .artifact-title {
      font-size: 13pt;
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 8px;
    }
    
    .artifact-description {
      font-size: 9pt;
      color: #6b7280;
      margin-bottom: 16px;
    }
    
    .artifact-visual {
      width: 100%;
      overflow: visible;
      background: #ffffff;
      border-radius: 6px;
      padding: 16px;
      page-break-inside: avoid;
    }
    
    .artifact-visual svg {
      width: 100% !important;
      height: auto !important;
      max-width: 100% !important;
      display: block !important;
      overflow: visible !important;
    }
    
    /* Ensure SVG elements render properly */
    .artifact-visual svg rect,
    .artifact-visual svg line,
    .artifact-visual svg path,
    .artifact-visual svg circle,
    .artifact-visual svg text {
      vector-effect: non-scaling-stroke;
    }
    
    .artifact-visual svg text {
      font-family: Arial, Helvetica, sans-serif !important;
    }
    
    .artifact-html {
      width: 100%;
      overflow: auto;
    }
    
    .artifact-table {
      width: 100%;
      overflow-x: auto;
    }
    
    .artifact-table table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9pt;
    }
    
    .artifact-table th,
    .artifact-table td {
      padding: 8px 12px;
      text-align: left;
      border: 1px solid #e5e7eb;
    }
    
    .artifact-table th {
      background: #f3f4f6;
      font-weight: 600;
      color: #374151;
    }
    
    .artifact-table tr:nth-child(even) {
      background: #f9fafb;
    }
    
    .table-note {
      font-size: 8pt;
      color: #9ca3af;
      font-style: italic;
      margin-top: 8px;
    }
    
    .artifact-data {
      background: #f9fafb;
      border-radius: 6px;
      padding: 16px;
    }
    
    .data-row {
      display: flex;
      padding: 6px 0;
      border-bottom: 1px solid #e5e7eb;
    }
    
    .data-row:last-child {
      border-bottom: none;
    }
    
    .data-key {
      font-weight: 600;
      color: #374151;
      min-width: 150px;
      text-transform: capitalize;
    }
    
    .data-value {
      color: #6b7280;
      flex: 1;
      word-break: break-word;
    }
    
    /* Footer */
    .report-footer {
      margin-top: 32px;
      padding-top: 16px;
      border-top: 1px solid #e5e7eb;
      text-align: center;
      font-size: 8pt;
      color: #9ca3af;
    }
    
    /* Print specific */
    @media print {
      body {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      
      .section {
        page-break-inside: avoid;
      }
      
      .report-header {
        page-break-after: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="report-container">
    <!-- Header -->
    <header class="report-header">
      <div class="header-content">
        <div class="report-type">${reportTypeLabel}</div>
        <h1 class="report-title">${pkg.title}</h1>
        <div class="report-meta">
          <div class="meta-item">
            <span>Created: ${formatDate(pkg.createdAt)}</span>
          </div>
          ${pkg.updatedAt ? `
          <div class="meta-item">
            <span>Updated: ${formatDate(pkg.updatedAt)}</span>
          </div>
          ` : ''}
          <div class="meta-item">
            <span class="status-badge">${pkg.status}</span>
          </div>
        </div>
      </div>
    </header>
    
    <!-- Content -->
    <main>
      ${sectionsHTML}
      ${artifactsHTML}
    </main>
    
    <!-- Footer -->
    <footer class="report-footer">
      <p>Generated by Emotix AI Team Platform</p>
    </footer>
  </div>
</body>
</html>
  `;
}

// ============================================================================
// HUMAN REVIEW ENDPOINTS
// ============================================================================

/**
 * POST /api/delivery-packages/:packageId/generate-pitch-deck
 * Generate a pitch deck from a delivery package's research data
 */
router.post('/:packageId/generate-pitch-deck', authenticate, async (req: AuthRequest, res: Response) => {
  let pitchDeckHoldTransactionId: string | undefined;
  let PitchDeckCreditService: any;

  try {
    const { packageId } = req.params;

    logger.info('🎤 Pitch deck generation requested', { packageId, userId: req.userId });

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await packageRepo.findOne({
      where: { id: packageId },
      relations: ['task', 'task.project', 'task.project.workspace', 'task.project.workspace.owner'],
    });

    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    // Verify access
    if (pkg.task?.project?.workspace?.owner?.id !== req.userId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    // Check if pitch deck already exists (with actual slides)
    if (pkg.metadata?.pitchDeck && pkg.metadata.pitchDeck.slides?.length > 0) {
      res.json({
        data: pkg.metadata.pitchDeck,
        message: 'Pitch deck already exists for this package',
      });
      return;
    }

    // 💰 CREDIT CHECK: Verify user has enough credits before generating pitch deck
    const { CreditService: CS } = await import('../services/CreditService');
    PitchDeckCreditService = CS;
    const userId = pkg.task.project.workspace.owner.id;

    const creditEstimate = await CS.estimateTaskCredits('create_pitch_deck', userId);

    if (!creditEstimate.hasEnoughCredits) {
      logger.warn('💰 Insufficient credits for pitch deck generation', {
        packageId, userId,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
      res.status(402).json({
        error: 'Insufficient credits',
        message: `You need ${creditEstimate.estimatedCredits} credits to generate a pitch deck, but you only have ${Math.floor(creditEstimate.currentBalance)} credits.`,
        required: creditEstimate.estimatedCredits,
        available: creditEstimate.currentBalance,
      });
      return;
    }

    // Hold credits before generation
    const holdResult = await CS.holdCredits({
      userId,
      amount: creditEstimate.estimatedCredits,
      reason: `Generate pitch deck: ${pkg.title}`,
      taskId: pkg.taskId,
    });

    pitchDeckHoldTransactionId = holdResult.transactionId;

    if (!holdResult.success) {
      res.status(402).json({
        error: 'Insufficient credits',
        message: holdResult.error || 'Could not reserve credits for pitch deck generation.',
      });
      return;
    }

    // Build context from package data
    const { executeCreatePitchDeck } = await import('../tools/pitchDeckTool');

    const contextParts: string[] = [];
    if (pkg.executiveSummary) contextParts.push(`Executive Summary: ${pkg.executiveSummary}`);
    if (pkg.keyFindings?.length) contextParts.push(`Key Findings: ${pkg.keyFindings.map((f: any) => typeof f === 'string' ? f : f.title || f.description).join('; ')}`);
    if (pkg.insights?.length) contextParts.push(`Insights: ${pkg.insights.map((i: any) => typeof i === 'string' ? i : i.title || i.description).join('; ')}`);
    if (pkg.recommendations?.length) contextParts.push(`Recommendations: ${pkg.recommendations.map((r: any) => typeof r === 'string' ? r : r.title || r.description).join('; ')}`);

    const pitchDeckResult = await executeCreatePitchDeck({
      topic: pkg.title,
      companyName: pkg.task?.project?.name || pkg.title,
      _workflowContext: {
        taskId: pkg.taskId,
        taskTitle: pkg.title,
        taskDescription: contextParts.join('\n\n'),
        projectId: pkg.projectId,
        projectName: pkg.task?.project?.name,
        workspaceId: pkg.workspaceId,
      },
    });

    // Store pitch deck data in package metadata
    const pitchDeckData = {
      html: pitchDeckResult.html,
      slides: pitchDeckResult.slides,
      totalSlides: pitchDeckResult.totalSlides,
      title: pkg.title,
      generatedAt: new Date().toISOString(),
    };

    pkg.metadata = {
      ...(pkg.metadata || {}),
      pitchDeck: pitchDeckData,
    };

    await packageRepo.save(pkg);

    // 💰 Release held credits (generation succeeded)
    if (pitchDeckHoldTransactionId) {
      await PitchDeckCreditService.releaseCredits(pitchDeckHoldTransactionId);
    }

    logger.info('✅ Pitch deck generated and saved', {
      packageId,
      slideCount: pitchDeckResult.totalSlides,
    });

    res.json({
      data: pitchDeckData,
      message: 'Pitch deck generated successfully',
    });
  } catch (error) {
    // 💰 Refund held credits on failure
    if (pitchDeckHoldTransactionId && PitchDeckCreditService) {
      try {
        await PitchDeckCreditService.refundCredits(pitchDeckHoldTransactionId, 'Pitch deck generation failed');
      } catch (refundErr) {
        logger.error('💰 Failed to refund pitch deck credits', { error: refundErr });
      }
    }
    logger.error('Pitch deck generation error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

import { LightweightQualityGate } from '../services/LightweightQualityGate';

/**
 * POST /api/delivery-packages/:packageId/validate
 * Run lightweight quality gate on a package
 */
router.post('/:packageId/validate', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;
    const { autoApproveThreshold, humanReviewThreshold } = req.body;

    logger.info('Running quality gate validation', { packageId, userId: req.userId });

    const result = await LightweightQualityGate.validatePackage(packageId, {
      autoApproveThreshold,
      humanReviewThreshold,
    });

    res.json({
      data: result,
      message: result.autoApproved 
        ? 'Package auto-approved based on quality score' 
        : result.needsHumanReview 
          ? 'Package flagged for human review' 
          : 'Package validation completed',
    });
  } catch (error) {
    logger.error('Quality gate validation error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/delivery-packages/workspace/:workspaceId/needs-review
 * Get packages that need human review
 */
router.get('/workspace/:workspaceId/needs-review', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { workspaceId } = req.params;

    const packages = await LightweightQualityGate.getPackagesNeedingReview(workspaceId);

    res.json({
      data: packages,
      count: packages.length,
    });
  } catch (error) {
    logger.error('Get packages needing review error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * POST /api/delivery-packages/:packageId/review
 * Human reviews a package (approve, request changes, or reject)
 */
router.post('/:packageId/review', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;
    const { action, notes, qualityOverride, reviewerId } = req.body;

    // Validate action
    if (!['approve', 'request_changes', 'reject'].includes(action)) {
      res.status(400).json({ error: 'Invalid action. Must be: approve, request_changes, or reject' });
      return;
    }

    logger.info('Processing human review', { 
      packageId, 
      action, 
      userId: req.userId,
      reviewerId 
    });

    // Use provided reviewerId or fall back to userId (for user-based reviews)
    const actualReviewerId = reviewerId || req.userId;

    const updatedPackage = await LightweightQualityGate.humanReview(
      packageId,
      actualReviewerId!,
      action,
      notes,
      qualityOverride
    );

    // Emit WebSocket event for real-time updates
    if (updatedPackage.workspaceId) {
      const { emitToWorkspace } = await import('../websocket/WebSocketService');
      emitToWorkspace(updatedPackage.workspaceId, 'package_reviewed', {
        packageId,
        action,
        reviewerId: actualReviewerId,
        status: updatedPackage.status,
      });
    }

    res.json({
      data: updatedPackage,
      message: action === 'approve' 
        ? 'Package approved successfully' 
        : action === 'request_changes'
          ? 'Changes requested - package returned to draft'
          : 'Package rejected',
    });
  } catch (error) {
    logger.error('Human review error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

/**
 * GET /api/delivery-packages/:packageId/quality
 * Get quality gate results for a package
 */
router.get('/:packageId/quality', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { packageId } = req.params;

    const packageRepo = AppDataSource.getRepository(TaskDeliveryPackage);
    const pkg = await packageRepo.findOne({
      where: { id: packageId },
      relations: ['reviewedBy'],
    });

    if (!pkg) {
      res.status(404).json({ error: 'Package not found' });
      return;
    }

    const qualityGate = pkg.customSections?.qualityGate || null;
    const humanReview = pkg.customSections?.humanReview || null;

    res.json({
      data: {
        packageId,
        status: pkg.status,
        qualityGate,
        humanReview,
        reviewedBy: pkg.reviewedBy ? {
          id: pkg.reviewedBy.id,
          name: pkg.reviewedBy.name,
        } : null,
        reviewedAt: pkg.reviewedAt,
        reviewNotes: pkg.reviewNotes,
      },
    });
  } catch (error) {
    logger.error('Get quality info error', ErrorFormatter.toLogFormat(error));
    res.status(500).json({ error: ErrorFormatter.getMessage(error) });
  }
});

export default router;

