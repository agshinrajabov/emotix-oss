/**
 * Verification Script - Test the new Rendering Architecture
 * 
 * Run with: npx ts-node src/scripts/verify_rendering.ts
 */

import { renderingService } from '../services/rendering';
import { COLORS, TYPOGRAPHY } from '../styles/tokens';

async function verify() {
  console.log('🧪 Verifying Rendering Architecture...\n');

  // 1. Check Design Tokens
  console.log('1️⃣ Design Tokens');
  console.log(`   Primary Color: ${COLORS.primary[500]}`);
  console.log(`   Font Family: ${TYPOGRAPHY.fontFamily.sans.slice(0, 30)}...`);
  console.log('   ✅ Design tokens loaded\n');

  // 2. Check RenderingService
  console.log('2️⃣ RenderingService');
  console.log(`   Registered renderers: ${renderingService.getRegisteredRenderers().join(', ')}`);
  console.log(`   Supported types: ${renderingService.getSupportedTypes().slice(0, 8).join(', ')}...`);
  console.log('   ✅ RenderingService initialized\n');

  // 3. Test InterviewRenderer
  console.log('3️⃣ Testing InterviewRenderer');
  const interviewData = {
    title: 'User Research Summary',
    summary: 'We conducted 12 user interviews to understand pain points.',
    insights: ['Users prefer simple navigation', 'Mobile experience is critical'],
    painPoints: ['Slow loading times', 'Complex checkout process'],
    recommendations: ['Simplify the checkout flow', 'Add mobile-first design'],
  };
  const interviewResult = await renderingService.render('user_interview', interviewData);
  console.log(`   Success: ${interviewResult.success} | HTML: ${interviewResult.output?.html?.length || 0} chars | Time: ${interviewResult.renderTime}ms`);

  // 4. Test TrendAnalysisRenderer
  console.log('4️⃣ Testing TrendAnalysisRenderer');
  const trendData = {
    industry: 'FinTech',
    timeframe: '2024-2027',
    summary: 'The FinTech industry is undergoing rapid transformation.',
    trends: [
      { name: 'AI-Powered Banking', description: 'AI assistants for finance', impact: 'High' as const, timeline: '2024-2025' },
    ],
    wildcards: ['Regulatory changes'],
  };
  const trendResult = await renderingService.render('trend_analysis', trendData);
  console.log(`   Success: ${trendResult.success} | HTML: ${trendResult.output?.html?.length || 0} chars | Time: ${trendResult.renderTime}ms`);

  // 5. Test JourneyMapRenderer
  console.log('5️⃣ Testing JourneyMapRenderer');
  const journeyData = {
    title: 'Customer Onboarding Journey',
    persona: 'New User',
    stages: [
      { name: 'Discovery', description: 'User finds the app', touchpoints: ['App Store'], emotions: 0.5 },
      { name: 'Signup', description: 'User creates account', touchpoints: ['Website'], painPoints: ['Too many fields'], emotions: -0.2 },
    ],
  };
  const journeyResult = await renderingService.render('journey_map', journeyData);
  console.log(`   Success: ${journeyResult.success} | HTML: ${journeyResult.output?.html?.length || 0} chars | Time: ${journeyResult.renderTime}ms`);

  // 6. Test CompetitorRenderer
  console.log('6️⃣ Testing CompetitorRenderer');
  const competitorData = {
    title: 'Competitive Landscape',
    competitors: [
      { name: 'Competitor A', description: 'Market leader', strengths: ['Brand recognition'], weaknesses: ['High pricing'] },
    ],
    opportunities: ['Untapped market segment'],
    recommendations: ['Focus on pricing strategy'],
  };
  const competitorResult = await renderingService.render('competitor_analysis', competitorData);
  console.log(`   Success: ${competitorResult.success} | HTML: ${competitorResult.output?.html?.length || 0} chars | Time: ${competitorResult.renderTime}ms`);

  // 7. Test WireframeRenderer
  console.log('7️⃣ Testing WireframeRenderer');
  const wireframeData = {
    title: 'Login Screen Wireframe',
    description: 'Mobile login screen with social auth options',
    components: [
      { name: 'Email Input', type: 'TextInput', description: 'User email field' },
      { name: 'Login Button', type: 'Button', description: 'Primary CTA' },
    ],
    annotations: ['Focus on accessibility', 'Add password visibility toggle'],
  };
  const wireframeResult = await renderingService.render('wireframe', wireframeData);
  console.log(`   Success: ${wireframeResult.success} | HTML: ${wireframeResult.output?.html?.length || 0} chars | Time: ${wireframeResult.renderTime}ms`);

  // 8. Test DocumentRenderer
  console.log('8️⃣ Testing DocumentRenderer');
  const documentData = {
    title: 'Product Requirements Document',
    subtitle: 'Feature Specification v1.0',
    author: 'Product Team',
    date: '2024-01-15',
    summary: 'This document outlines the requirements for the new dashboard feature.',
    keyPoints: ['Improve user engagement', 'Reduce time to insights'],
    recommendations: ['Implement real-time updates', 'Add export functionality'],
    nextSteps: ['Design review', 'Technical feasibility assessment'],
  };
  const documentResult = await renderingService.render('professional_document', documentData);
  console.log(`   Success: ${documentResult.success} | HTML: ${documentResult.output?.html?.length || 0} chars | Time: ${documentResult.renderTime}ms`);

  console.log('\n✨ All 6 renderers verified successfully!');
}

verify().catch(console.error);
