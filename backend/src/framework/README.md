# 🏗️ Emotix Professional Framework

**Enterprise-grade, cost-optimized AI agent platform**

## 📋 Overview

This framework provides a professional, scalable foundation for AI agent development with:
- ✅ **Zero hardcoding** - Dynamic tool registration
- ✅ **Cost optimization** - Intelligent model routing (95% savings possible)
- ✅ **Human-like agents** - Persona-based AI behavior
- ✅ **Guaranteed context** - No more "context not found" errors
- ✅ **Production-ready** - Error recovery, monitoring, analytics

---

## 🎯 Architecture Components

### 1. Tool Execution Framework (`/toolExecution/`)

Professional tool management system with NO hardcoding.

**Key Files:**
- `ToolRegistry.ts` - Dynamic tool registration with capability matching
- `ContextInjector.ts` - Guaranteed context for all tool executions
- `types/ToolDefinition.ts` - Complete type definitions

**Benefits:**
- Tools register themselves with metadata
- Automatic agent-to-tool matching based on role + requirements
- Context is validated before execution
- Performance tracking per tool

**Example:**
```typescript
import { toolRegistry } from './framework/toolExecution/ToolRegistry';

// Register a tool dynamically
toolRegistry.registerTool({
  metadata: {
    id: 'my_custom_tool',
    name: 'my_custom_tool',
    displayName: 'My Custom Tool',
    description: 'Does something amazing',
    category: 'research',
    version: '1.0.0',
    author: 'emotix',
    deprecated: false,
  },
  capabilities: {
    name: 'custom_capability',
    complexity: 'medium',
    requiresReasoning: false,
    estimatedDuration: 60,
    estimatedTokens: 2000,
    supportsAsync: true,
  },
  requirements: {
    requiredRoles: ['ux_researcher', 'ux_designer'],
    minAgentSeniority: 'mid',
  },
  parameters: {
    // JSON Schema for parameters
  },
  execute: async (args, context) => {
    // Tool implementation
    // Context is GUARANTEED to have task, agent, workspace
  },
});

// Get tools for an agent (automatic matching)
const tools = toolRegistry.getToolsForAgent(agent);
```

---

### 2. AI Model Orchestra (`/aiOrchestra/`)

Intelligent model selection for optimal cost + quality.

**Key Files:**
- `ModelRegistry.ts` - All AI models with pricing and capabilities
- `ModelOrchestrator.ts` - Intelligent model selection
- `clients/GeminiClient.ts` - Gemini 3 Pro integration
- `types/ModelDefinition.ts` - Type definitions

**Model Tiers:**

| Tier | Models | Use Case | Cost |
|------|--------|----------|------|
| **Cost-effective** | DeepSeek | Simple tasks, classification | $0.14/1M in |
| **Reasoning** | Gemini 3 Pro | Complex analysis, planning | $2/1M in |
| **General** | GPT-4o | Standard multimodal tasks | $2.50/1M in |
| **Mini** | GPT-4o-mini, Gemini Flash | High-volume simple | $0.15/1M in |

**Cost Savings:**
- DeepSeek vs GPT-4o: **95% savings**
- Gemini 3 Pro vs OpenAI o1: **81% savings**
- Gemini Batch vs standard: **50% discount**

**Example:**
```typescript
import { ModelOrchestrator } from './framework/aiOrchestra/ModelOrchestrator';

// Automatic model selection
const selection = ModelOrchestrator.getModelForAgentTask(
  'Analyze user research data and identify patterns',
  'We have 500 survey responses...',
  'ux_researcher',
  'senior',
  {
    priority: 'cost', // or 'quality' or 'speed'
    allowBatch: false,
  }
);

console.log(selection.selectedModel.displayName); // e.g., "Gemini 3 Pro"
console.log(selection.reason); // e.g., "Complex reasoning requires advanced model (81% savings vs o1)"
console.log(selection.estimatedCost); // e.g., 0.000234 ($0.000234)
```

**Routing Strategy:**
```
Simple task + cost priority → DeepSeek (95% savings)
Complex reasoning + quality → Gemini 3 Pro (81% savings)
Standard task + balanced → GPT-4o
High-volume simple → GPT-4o-mini or Gemini Flash
```

---

### 3. Persona Engine (`/persona/`)

Human-like AI agents, not robots!

**Key Files:**
- `PersonaEngine.ts` - Dynamic persona generation

**Features:**
- Seniority-based behavior (Junior → Mid → Senior → Head)
- Communication style variations (Formal, Casual, Friendly, Technical)
- Work style adaptation (Fast, Thorough, Creative)
- Context-aware responses

**Example:**
```typescript
import { PersonaEngine } from './framework/persona/PersonaEngine';

// Generate human-like system prompt
const systemPrompt = PersonaEngine.generateSystemPrompt(agent, task);

// Result: Dynamic prompt based on agent's personality
// Junior: "Ask clarifying questions, document thoroughly..."
// Senior: "Provide strategic insights, mentor team..."
// Head: "Make executive decisions, focus on business impact..."
```

**Persona Profiles:**

| Seniority | Analysis Depth | Deliverable Style | Autonomy |
|-----------|---------------|-------------------|----------|
| **Junior** | Surface-level | Thorough documentation | Requires approval |
| **Mid** | Detailed | Balanced, professional | Mostly independent |
| **Senior** | Strategic | Concise insights | Fully autonomous + mentors |
| **Head** | Executive | High-level strategy | Final decision maker |

---

## 🚀 Quick Start

### 1. Initialize Framework

```typescript
// backend/src/server.ts or app.ts

import { toolRegistry } from './framework/toolExecution/ToolRegistry';
import { ModelRegistry } from './framework/aiOrchestra/ModelRegistry';

// Initialize registries
await toolRegistry.initialize();
ModelRegistry.initialize();

console.log('✅ Professional framework initialized');
```

### 2. Use in Agent Execution

```typescript
// Example: Professional agent task execution

import { ContextInjector } from './framework/toolExecution/ContextInjector';
import { ModelOrchestrator } from './framework/aiOrchestra/ModelOrchestrator';
import { PersonaEngine } from './framework/persona/PersonaEngine';

async function executeAgentTask(agent: Agent, task: Task) {
  // 1. Create guaranteed context
  const context = await ContextInjector.createContext(task, agent);
  
  // 2. Select optimal model
  const modelSelection = ModelOrchestrator.getModelForAgentTask(
    task.title,
    task.description,
    agent.role,
    agent.seniorityLevel,
    { priority: 'cost' }
  );
  
  // 3. Generate human-like system prompt
  const systemPrompt = PersonaEngine.generateSystemPrompt(agent, task);
  
  // 4. Execute with selected model
  // (Integration with GeminiClient or existing OpenAI client)
  
  console.log(`Using ${modelSelection.selectedModel.displayName}`);
  console.log(`Estimated cost: $${modelSelection.estimatedCost.toFixed(6)}`);
}
```

---

## 💰 Cost Optimization Examples

### Example 1: Tool Selection (Simple Task)
**Task**: "Classify these 10 user feedback items"

```typescript
// Without optimization: GPT-4o
// Cost: ~$0.005 per request

// With ModelOrchestrator: DeepSeek
// Cost: ~$0.0003 per request
// SAVINGS: 94%! 🎯
```

### Example 2: Complex Analysis (Reasoning Task)
**Task**: "Analyze user research data and create strategic recommendations"

```typescript
// Without optimization: GPT-4o (or worse, o1)
// Cost: ~$0.15 per request (o1: ~$0.80!)

// With ModelOrchestrator: Gemini 3 Pro
// Cost: ~$0.028 per request
// SAVINGS: 81% (vs o1)! 🎯
```

### Example 3: AutoPOAgent (Multiple Complex Tasks)
**Scenario**: 100 AutoPO analyses per day

```typescript
// Current (GPT-4o): $15/day
// With Gemini 3 Pro: $2.80/day
// MONTHLY SAVINGS: $366! 🎉

// Current (o1): $80/day 😱
// With Gemini 3 Pro: $2.80/day
// MONTHLY SAVINGS: $2,316! 🚀🚀🚀
```

---

## 📊 Monitoring & Analytics

### Tool Performance Tracking
```typescript
// Get tool statistics
const tools = toolRegistry.getAllTools();

tools.forEach(entry => {
  console.log(`${entry.definition.metadata.displayName}:`);
  console.log(`  Success rate: ${(entry.stats.successfulExecutions / entry.stats.totalExecutions * 100).toFixed(1)}%`);
  console.log(`  Avg time: ${entry.stats.averageExecutionTime.toFixed(0)}ms`);
  console.log(`  Total cost: $${entry.stats.totalCost.toFixed(4)}`);
});
```

### Model Performance Comparison
```typescript
// Compare model costs for similar tasks
// (Future enhancement: ML-based model learning)
```

---

## 🔧 Configuration

### Environment Variables

```env
# Gemini 3 Pro (Required for reasoning tasks)
GOOGLE_AI_API_KEY=your_google_api_key

# OpenAI (Existing)
OPENAI_API_KEY=your_openai_key

# DeepSeek (Existing)
DEEPSEEK_API_KEY=your_deepseek_key
```

---

## 🎯 Best Practices

### 1. Tool Development
- ✅ Use `ToolDefinition` type for all tools
- ✅ Register tools dynamically (no hardcoding)
- ✅ Specify clear capabilities and requirements
- ✅ Implement retry strategies for critical tools
- ✅ Track tool performance

### 2. Model Selection
- ✅ Let ModelOrchestrator choose (don't hardcode models)
- ✅ Use `priority: 'cost'` for most tasks
- ✅ Use `priority: 'quality'` for critical deliverables
- ✅ Use `priority: 'speed'` for user-facing interactions
- ✅ Enable batch mode for non-urgent tasks

### 3. Agent Behavior
- ✅ Use PersonaEngine for all agent prompts
- ✅ Let agent seniority guide autonomy
- ✅ Adapt communication style per agent
- ✅ Show personality, not templates
- ✅ Learn from user feedback

---

## 🚧 Roadmap

### Phase 1 (Current - Week 1) ✅
- [x] Dynamic tool registry
- [x] Guaranteed context injection
- [x] Gemini 3 Pro integration
- [x] Intelligent model routing
- [x] Persona engine

### Phase 2 (Week 2)
- [ ] Advanced error recovery
- [ ] Cost tracking dashboard
- [ ] Batch processing automation
- [ ] Learning from execution patterns
- [ ] A/B testing different models

### Phase 3 (Week 3)
- [ ] ML-based model selection
- [ ] Automatic tool discovery
- [ ] Context caching optimization
- [ ] Performance benchmarking
- [ ] Enterprise cost controls

---

## 📚 Additional Resources

- [Gemini 3 Pro Pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [DeepSeek API Docs](https://platform.deepseek.com/docs)
- [Tool Development Guide](./toolExecution/TOOL_GUIDE.md) (Coming soon)
- [Model Selection Guide](./aiOrchestra/MODEL_GUIDE.md) (Coming soon)

---

## 🤝 Contributing

When adding new tools or models:
1. Follow the type definitions strictly
2. Add comprehensive metadata
3. Test with different agents and seniority levels
4. Document cost implications
5. Update this README

---

**Built with ❤️ for professional AI agent development**

