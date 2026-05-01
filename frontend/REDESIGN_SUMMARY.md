# Emotix Minimal Redesign - Implementation Summary

## ✅ Completed

### 1. Better Error Handling for Broken Reports
- **Error states are now context-aware** with 3 distinct messages:
  - "Product Brief In Progress" (orange warning) - when still generating
  - "Product Brief Unavailable" (red alert) - when generation failed
  - "Product Brief Not Found" (red alert) - when deleted/invalid link
- **Actionable buttons**:
  - "Back to Products" - always available
  - "Start New Product" - for failed briefs
  - "Create Another" - for in-progress briefs
- **Clear messaging** explains what happened and what to do next

### 2. Complete Rebranding (Research → Product Development)
**Terminology changes across all pages:**
- ❌ "Generate Research" → ✅ "Generate Brief"
- ❌ "Research History" → ✅ "Products"
- ❌ "New Research" → ✅ "New Product"
- ❌ "Deep Research" → ✅ "Product Discovery"
- ❌ "Select research depth" → ✅ "Select brief type"
- ❌ "Your past product research" → ✅ "Your product briefs"

**Value proposition updated:**
- Old: "Transform your idea into validated research"
- New: "Turn your idea into a validated product brief"
- Tagline: "AI agents analyze your market, interview users, and create a complete product brief in minutes"

**Template names:**
- Quick Validation - Market & competitor analysis
- Product Discovery - Market analysis + user insights
- Complete Brief - Full product development package

### 3. Company Logo in Header
- Real logo (`/logo.svg`) now displays in MinimalHeader
- 32x32px with 6px border radius
- Clean, professional appearance
- Replaces gradient placeholder

---

## 🚨 Issues & Recommendations

### Issue #4: Generation Error Handling
**Current problem:** If generation breaks, a partial/broken report may still be created.

**Recommended solution:**
1. **Backend changes:**
   - Add error boundaries in `AgentOrchestrator.ts`
   - On critical error: emit `task_cancelled` event
   - Clean up partial deliverables
   - Mark task as `failed` (not `completed`)

2. **Frontend changes:**
   - Listen for `task_cancelled` event in `generating/page.tsx`
   - Show "Generation Failed" state with specific error
   - Offer "Retry" button that creates new task
   - Don't navigate to `/research/:id` on failure

**Implementation needed:**
```typescript
// Backend: AgentOrchestrator.ts
try {
  await this.executeToolsPipeline();
  await this.createDeliveryPackage();
} catch (error) {
  // Cancel task and clean up
  await this.cancelTask(taskId, error.message);
  this.wsService.emitToWorkspace(workspaceId, 'task_cancelled', {
    taskId,
    error: error.message
  });
  throw error;
}
```

---

## 💡 Proposal: 24/7 AI Visibility Feature

### Problem Statement
The old sidebar showed background agents working → gave feeling of "24/7 digital office"
New minimal design removed this → **lose that valuable visibility**

### Proposed Solution: Activity System

#### 1. **Activity Indicator in Header** (Always Visible)
```
Header:  [Logo]  [Activity Badge]  [History]  [Avatar▼]
                      ↓
              Shows: "2 agents working"
```

- **Subtle animated badge** when agents are active
- **Number shows:** Active agents count
- **Click opens:** Activity dropdown or navigates to Activity page

#### 2. **Activity Page** (`/activity`)
Real-time feed of what's happening:

```
┌─────────────────────────────────────┐
│ Activity                            │
│ See what your AI agents are doing   │
├─────────────────────────────────────┤
│ 🟢 NOW WORKING                      │
│   • Market analysis for "SaaS..."   │
│     Started 5 minutes ago           │
│   • User interviews for "Market..." │
│     Started 1 hour ago              │
├─────────────────────────────────────┤
│ ✅ COMPLETED TODAY                  │
│   • Product brief for "SaaS..."     │
│     Completed 2 hours ago          │
│   • Competitor analysis             │
│     Completed 4 hours ago          │
├─────────────────────────────────────┤
│ 📊 WHILE YOU WERE AWAY (Last 24h)  │
│   • 3 product briefs completed      │
│   • 12 market insights gathered     │
│   • 8 user interviews conducted     │
└─────────────────────────────────────┘
```

#### 3. **"While You Were Away" Summary**
On History page, show compact summary:

```
┌──────────────────────────────────┐
│ 💼 Your AI Office Update         │
│ Since you were last here:        │
│  • 2 product briefs completed    │
│  • 8 insights discovered         │
│  View activity →                 │
└──────────────────────────────────┘
```

#### 4. **Notification Dot**
- Red dot on Activity badge when new completions
- Clears when user views Activity page

### Implementation Plan

**Phase 1: Header Badge (Quick Win)**
- Add Activity badge to MinimalHeader
- Show count of active tasks
- Link to Activity page

**Phase 2: Activity Page**
- Create `/activity` route
- Real-time WebSocket updates
- Show active + completed tasks

**Phase 3: "While Away" Summary**
- Track last visit timestamp
- Calculate activity since then
- Show banner on History page

**Files to Create:**
- `app/(dashboard)/activity/page.tsx` - Activity feed page
- `components/activity/ActivityBadge.tsx` - Header badge component
- `components/activity/ActivityFeed.tsx` - Feed component
- `components/activity/WhileAwayBanner.tsx` - Summary banner

**Files to Modify:**
- `components/layout/MinimalHeader.tsx` - Add Activity badge
- `app/(dashboard)/history/page.tsx` - Add "While Away" banner
- `lib/store/activityStore.ts` - (New) Track active agents

---

## API Endpoints Needed (Backend)

```typescript
// GET /api/activity/active
// Returns currently running tasks/agents

// GET /api/activity/recent?since={timestamp}
// Returns completed activity since timestamp

// GET /api/activity/summary
// Returns counts: active, completed today, insights, etc.
```

---

## Design Specs: Activity Badge

**Idle State:**
```
[Activity icon - gray, no badge]
```

**Active State:**
```
[Activity icon - blue] (2)  ← badge with count
      ↑ gentle pulse animation
```

**New Completions:**
```
[Activity icon - blue] • ← red notification dot
```

**Style:**
- Icon: 18px
- Badge: 14px height, 6px padding, #6172f3 bg
- Dot: 8px, #ef4444, absolute top-right

---

## Migration Notes

All changes are **backwards compatible**:
- Old `/workspace/:id/reports/:reportId` → redirects to `/research/:id`
- Old `/dashboard?tab=reports` → redirects to `/history`
- Old `/start` → redirects to `/`

**No data migration needed** - all existing projects/reports work with new UI.

---

## What's Next?

**Priority 1: Generation Error Handling** (Issue #4)
- Prevents broken reports from being created
- Essential for data integrity

**Priority 2: Activity System** (Issue #5)
- Restores "24/7 digital office" feeling
- Differentiates from competitors

**Priority 3: Polish**
- Add loading skeletons
- Improve mobile responsiveness
- Add keyboard shortcuts (Cmd+K for search)

---

## Questions for Review

1. **Activity System**: Do you prefer header badge + separate page, or inline activity feed on History page?

2. **Error Handling**: Should failed generations automatically retry, or require manual retry?

3. **Terminology**: Any other "research" words that need changing?

4. **Logo**: Is 32px the right size, or should it be larger/smaller?

5. **Future**: Should we add a "New Product" button in header (always visible) or keep it only on empty states?
