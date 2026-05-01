import { logger } from '../config/logger';
import { UnifiedAIService } from '../framework/integration/UnifiedAIService';
import { JSONRepair } from '../utils/jsonRepair';
import { ContextBuilder, type GenericToolContext } from '../services/ContextBuilder';

/**
 * 💻 CODE COMPONENT GENERATOR TOOL
 * 
 * Generates functional code components for various frameworks
 */

interface CodeComponentArgs {
  topic?: string; // 🤖 Added for AI Generation
  
  name?: string;
  description?: string;
  framework?: 'react' | 'vue' | 'html';
  componentType?: 'page' | 'component' | 'layout' | 'form' | 'list' | 'card';
  features?: string[];
  styling?: 'tailwind' | 'css-modules' | 'inline' | 'styled-components';
  typescript?: boolean;
  
  // 🎯 Workflow Context (injected by ToolExecutionService)
  _workflowContext?: {
    taskId?: string;
    taskTitle?: string;
    taskDescription?: string;
    projectId?: string;
    projectName?: string;
    workspaceId?: string;
    workspaceName?: string;
    agentRole?: string;
  };
}

interface CodeFile {
  filename: string;
  content: string;
  language: string;
}

/**
 * 🎯 Generate Code Component (Main Entry Point)
 */
export async function executeGenerateCodeComponent(args: CodeComponentArgs): Promise<{
  type: 'code_component';
  files: CodeFile[];
  framework: string;
  componentName: string;
  entryPoint: string;
}> {
  try {
    // 🎯 DYNAMIC CONTEXT: Use workflow context for intelligent defaults
    const ctx = args._workflowContext;

    // 🔧 CONTEXT ENRICHMENT: Load project context for code component
    let codeContext: GenericToolContext | null = null;
    if (ctx?.taskId) {
      try {
        const { Task } = require('../models/Task');
        const { AppDataSource } = require('../config/database');
        const taskRepo = AppDataSource.getRepository(Task);
        const task = await taskRepo.findOne({
          where: { id: ctx.taskId },
          relations: ['project'],
        });
        if (task?.project) {
          codeContext = ContextBuilder.forTool('generate_code_component', {
            project: task.project,
            projectKnowledge: task.project.projectKnowledge,
          });
          logger.info('🔧 Loaded project context for code component', {
            projectName: codeContext?.projectName,
            industry: codeContext?.industry,
          });
        }
      } catch (error) {
        logger.warn('⚠️ Could not load project context for code component', {
          error: error instanceof Error ? error.message : 'Unknown',
        });
      }
    }

    let { name, description, framework = 'react', componentType = 'component', features } = args;

    // Dynamic topic: args → taskTitle → taskDescription
    const topic = args.topic || ctx?.taskTitle || ctx?.taskDescription;

    // 🤖 AI GENERATION MODE
    if (topic && (!name || !description)) {
      logger.info('🤖 AI Generation Mode: Generating Code Component spec from topic', { topic });
      const aiResult = await generateCodeComponentWithAI(topic, codeContext, ctx);
      
      name = aiResult.name;
      description = aiResult.description;
      framework = aiResult.framework || framework;
      componentType = aiResult.componentType || componentType;
      features = aiResult.features || features;
      
      Object.assign(args, aiResult);
    }

    // Defaults
    name = name || 'MyComponent';
    description = description || 'A reusable component';

    logger.info('💻 Generating Code Component', {
      name,
      framework,
      componentType,
    });

    const componentName = toPascalCase(name);
    const files: CodeFile[] = [];

    switch (framework) {
      case 'react':
        files.push(...generateReactComponent(componentName, { ...args, name, description, framework, componentType }));
        break;
      case 'vue':
        files.push(...generateVueComponent(componentName, { ...args, name, description, framework, componentType }));
        break;
      case 'html':
        files.push(...generateHTMLComponent(componentName, { ...args, name, description, framework, componentType }));
        break;
    }

    const entryPoint = files[0]?.filename || 'index.tsx';

    logger.info('✅ Code Component generated successfully', {
      fileCount: files.length,
      framework,
    });

    return {
      type: 'code_component',
      files,
      framework,
      componentName,
      entryPoint,
    };
  } catch (error) {
    logger.error('Failed to generate Code Component', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
}

/**
 * 🤖 Generate Code Component Spec with AI
 */
async function generateCodeComponentWithAI(topic: string, projectContext?: GenericToolContext | null, workflowContext?: { workspaceId?: string; taskId?: string }): Promise<CodeComponentArgs> {
  const response = await UnifiedAIService.complete({
    taskTitle: `Generate Code Component Specification`,
    taskDescription: `Create a component spec for: ${topic}`,
    workspaceId: workflowContext?.workspaceId,
    taskId: workflowContext?.taskId,
    systemPrompt: `You are a Senior Frontend Developer.
    
TASK: Define a code component specification based on the topic.

FORMAT: Return ONLY valid JSON:
{
  "name": "UserProfileCard",
  "description": "A card component displaying user avatar, name, role, and quick actions",
  "framework": "react",
  "componentType": "card",
  "features": [
    "Avatar with online status",
    "User name and role display",
    "Action buttons (Edit, Message)",
    "Hover effects"
  ],
  "styling": "tailwind",
  "typescript": true
}

RULES:
- name: PascalCase, descriptive
- framework: react | vue | html
- componentType: page | component | layout | form | list | card
- features: 3-5 specific features`,
    userPrompt: `Topic: ${topic}${projectContext?.projectName ? `\nProduct: ${projectContext.projectName}` : ''}${projectContext?.industry ? `\nIndustry: ${projectContext.industry}` : ''}${projectContext?.goals?.primary ? `\nGoal: ${projectContext.goals.primary}` : ''}\n\nGenerate JSON specification.`,
    priority: 'quality',
    temperature: 0.6,
  });

  try {
    const result = JSONRepair.repairAndParse(response.content || '{}');
    return result.data as CodeComponentArgs;
  } catch (error) {
    logger.error('❌ Failed to parse Code Component AI response', { error });
    return {
      name: 'GeneratedComponent',
      description: topic,
      framework: 'react',
      componentType: 'component',
      features: ['Auto-generated from topic'],
    };
  }
}

/**
 * ⚛️ Generate React Component
 */
function generateReactComponent(name: string, args: CodeComponentArgs): CodeFile[] {
  const ext = args.typescript !== false ? 'tsx' : 'jsx';
  const typeAnnotation = args.typescript !== false ? ': React.FC' : '';
  
  const componentCode = `import React from 'react';
${args.styling === 'css-modules' ? `import styles from './${name}.module.css';` : ''}

/**
 * ${args.description}
 * 
 * Features:
 * ${(args.features || ['Basic component']).map(f => `* - ${f}`).join('\n')}
 */
${args.typescript !== false ? `
interface ${name}Props {
  className?: string;
  children?: React.ReactNode;
}
` : ''}
const ${name}${typeAnnotation}${args.typescript !== false ? `<${name}Props>` : ''} = ({ className, children }) => {
  return (
    <div className={\`${args.styling === 'css-modules' ? '${styles.container}' : `${name.toLowerCase()}-container`} \${className || ''}\`}>
      <h2 className="${args.styling === 'css-modules' ? 'styles.title' : 'title'}">${name}</h2>
      <p className="${args.styling === 'css-modules' ? 'styles.description' : 'description'}">
        ${args.description}
      </p>
      {children}
    </div>
  );
};

export default ${name};
`;

  const files: CodeFile[] = [
    { filename: `${name}.${ext}`, content: componentCode, language: ext },
  ];

  // Add CSS module if needed
  if (args.styling === 'css-modules') {
    files.push({
      filename: `${name}.module.css`,
      content: `.container {
  padding: 24px;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.title {
  font-size: 24px;
  font-weight: 600;
  margin: 0 0 12px;
  color: #1f2937;
}

.description {
  font-size: 16px;
  color: #6b7280;
  margin: 0;
}
`,
      language: 'css',
    });
  }

  return files;
}

/**
 * 💚 Generate Vue Component
 */
function generateVueComponent(name: string, args: CodeComponentArgs): CodeFile[] {
  const componentCode = `<template>
  <div class="${name.toLowerCase()}-container" :class="className">
    <h2 class="title">${name}</h2>
    <p class="description">{{ description }}</p>
    <slot></slot>
  </div>
</template>

<script setup${args.typescript !== false ? ' lang="ts"' : ''}>
/**
 * ${args.description}
 * 
 * Features:
 * ${(args.features || ['Basic component']).map(f => `* - ${f}`).join('\n')}
 */

${args.typescript !== false ? `
interface Props {
  className?: string;
}
` : ''}
const props = defineProps${args.typescript !== false ? '<Props>' : ''}({
  className: { type: String, default: '' },
});

const description = "${args.description}";
</script>

<style scoped>
.${name.toLowerCase()}-container {
  padding: 24px;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.title {
  font-size: 24px;
  font-weight: 600;
  margin: 0 0 12px;
  color: #1f2937;
}

.description {
  font-size: 16px;
  color: #6b7280;
  margin: 0;
}
</style>
`;

  return [
    { filename: `${name}.vue`, content: componentCode, language: 'vue' },
  ];
}

/**
 * 🌐 Generate HTML/CSS/JS Component
 */
function generateHTMLComponent(name: string, args: CodeComponentArgs): CodeFile[] {
  const htmlCode = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${name}</title>
  <link rel="stylesheet" href="${name.toLowerCase()}.css">
</head>
<body>
  <!--
    ${args.description}
    
    Features:
    ${(args.features || ['Basic component']).map(f => `- ${f}`).join('\n    ')}
  -->
  
  <div class="${name.toLowerCase()}-container">
    <h2 class="title">${name}</h2>
    <p class="description">${args.description}</p>
  </div>
  
  <script src="${name.toLowerCase()}.js"></script>
</body>
</html>
`;

  const cssCode = `.${name.toLowerCase()}-container {
  max-width: 800px;
  margin: 40px auto;
  padding: 24px;
  border-radius: 12px;
  background: #ffffff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.title {
  font-size: 24px;
  font-weight: 600;
  margin: 0 0 12px;
  color: #1f2937;
}

.description {
  font-size: 16px;
  color: #6b7280;
  margin: 0;
  line-height: 1.6;
}
`;

  const jsCode = `/**
 * ${name} Component
 * ${args.description}
 */

document.addEventListener('DOMContentLoaded', () => {
  console.log('${name} component initialized');
  
  // Add your component logic here
});
`;

  return [
    { filename: `${name.toLowerCase()}.html`, content: htmlCode, language: 'html' },
    { filename: `${name.toLowerCase()}.css`, content: cssCode, language: 'css' },
    { filename: `${name.toLowerCase()}.js`, content: jsCode, language: 'javascript' },
  ];
}

/**
 * 📝 Utilities
 */
function toPascalCase(str: string): string {
  return str
    .split(/[-_\s]+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');
}
