
import { ReportTemplateFactory } from '../services/reportTemplates/ReportTemplateFactory';
import { ReportConfigService } from '../services/ReportConfigService';


async function verify() {
  console.log('🧪 Verifying Strategic Vision Capabilities...');

  // 1. Verify Report Type Inference
  const taskTitle = 'Create a Strategic Vision 2030 for Emotix';
  const reportType = ReportConfigService.inferReportTypeFromTaskTitle(taskTitle);
  console.log(`🔍 Inferred Report Type: ${reportType} (Expected: strategic_vision)`);

  if (reportType !== 'strategic_vision') {
    console.error('❌ Failed to infer strategic_vision type');
    process.exit(1);
  }

  // 2. Verify Template Factory
  console.log('🏭 Creating Template via Factory...');
  const mockContext = {
    agent: { id: 'agent-123', name: 'Futurist', role: 'futurist' } as any,
    task: { id: 'task-123', title: taskTitle, project: { workspace: { id: 'ws-123' } } } as any,
    deliverables: [], // Empty deliverables to force title inference
  };

  try {
    // Factory determines type from context (using deliverables or task title fallback)
    const template = ReportTemplateFactory.createTemplate(mockContext as any);
    console.log('✅ Template created successfully');

    const layout = template.getLayout();
    console.log('📐 Layout obtained:');
    console.log(`   - Theme Primary: ${layout.theme?.primaryColor}`);
    console.log(`   - Sections: ${layout.sections.length}`);
    console.log(`   - Badge: ${layout.displayConfig?.badgeText}`);

    if (layout.displayConfig?.badgeText !== 'STRATEGY') {
      console.error('❌ Incorrect badge text');
    }
    
    if (layout.theme?.primaryColor !== '#7C3AED') {
        console.error('❌ Incorrect primary color');
    }

  } catch (error) {
    console.error('❌ Failed to create template:', error);
  }

  // 3. Verify Tool Config
  console.log('🛠️ Verifying Tool Configuration...');
  const toolName = 'predict_industry_trends';
  const toolConfig = ReportConfigService.getToolConfig(toolName);
  
  if (toolConfig) {
      console.log(`✅ Tool '${toolName}' found`);
      console.log(`   - Display Name: ${toolConfig.displayName}`);
      console.log(`   - Template Category: ${toolConfig.templateCategory}`);
      
      if (toolConfig.templateCategory !== 'strategic') {
          console.error('❌ Incorrect template category');
      }
  } else {
      console.error(`❌ Tool '${toolName}' not found in config`);
  }

  console.log('✨ Verification Complete');
}

verify().catch(console.error);
