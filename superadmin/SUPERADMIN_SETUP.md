# 🛡️ SuperAdmin Dashboard - Setup & Usage Guide

## 📋 Overview

The SuperAdmin Dashboard is a dedicated Next.js application for managing the Emotix platform, providing comprehensive analytics, user management, and system monitoring capabilities.

---

## 🎯 Features

### ✅ **1. Authentication & Security**
- JWT-based authentication
- Protected routes with middleware
- SuperAdmin role verification
- Auto-redirect based on auth state

### ✅ **2. Dashboard (Main)**
- System health metrics
- User activity overview
- Revenue vs Cost analysis
- Key performance indicators
- Real-time data visualization

### ✅ **3. Cost Analytics**
- Platform-wide cost tracking
- Service breakdown (Bar/Pie charts)
- Background agent costs
- Time range filtering (7/30/90 days)
- Token usage analysis

### ✅ **4. User Management**
- User list with search & filters
- Edit user plans (FREE/PRO/TEAM)
- Edit user quotas (projects, tasks, agents, chat, BG agents)
- Ban/Unban users
- View user details & workspaces

### ✅ **5. Background Agents Monitoring**
- Active agent list
- Job history & status
- Performance metrics (runs, cost, duration)
- Manual trigger capability
- Real-time status updates

---

## 🚀 Getting Started

### **1. Install Dependencies**

```bash
cd /Users/agshinrajabov/projects/emotix/superadmin
npm install
```

### **2. Configure Environment**

Create `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

### **3. Start Development Server**

```bash
npm run dev
```

The SuperAdmin dashboard will be available at: `http://localhost:3000`

---

## 🔑 SuperAdmin Accounts

### **Created Accounts:**

Run the `createSuperAdmin` script in `backend/src/scripts/createSuperAdmin.ts`
with `ADMIN_EMAIL` and `ADMIN_PASSWORD` env vars set. Example:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=changeme123 \
  npx ts-node backend/src/scripts/createSuperAdmin.ts
```

### **Login Process:**

1. Navigate to `http://localhost:3000` (auto-redirects to `/login`)
2. Enter credentials
3. JWT token is stored in `localStorage`
4. Backend verifies SuperAdmin role via `/api/superadmin/dashboard`
5. Access granted → Redirect to `/dashboard`

---

## 📁 Project Structure

```
superadmin/
├── app/
│   ├── login/                    # Login page
│   │   └── page.tsx
│   ├── dashboard/                # Main dashboard
│   │   ├── layout.tsx           # (with ProtectedRoute)
│   │   └── page.tsx
│   ├── analytics/                # Cost analytics
│   │   ├── layout.tsx           # (with ProtectedRoute)
│   │   └── page.tsx
│   ├── users/                    # User management
│   │   ├── layout.tsx           # (with ProtectedRoute)
│   │   └── page.tsx
│   ├── background-agents/        # BG agents monitoring
│   │   ├── layout.tsx           # (with ProtectedRoute)
│   │   └── page.tsx
│   ├── page.tsx                  # Root (redirects)
│   └── layout.tsx                # Root layout
├── components/
│   ├── ProtectedRoute.tsx        # Auth wrapper
│   ├── dashboard/
│   │   └── Sidebar.tsx           # Navigation sidebar
│   ├── users/
│   │   ├── EditPlanModal.tsx     # Edit user plan
│   │   └── EditQuotaModal.tsx    # Edit user quota
│   └── charts/                   # Chart components
├── lib/
│   ├── auth.ts                   # Auth utilities
│   └── api/
│       └── client.ts             # API client
└── public/                       # Static assets
```

---

## 🔌 Backend API Endpoints

### **Authentication**
- `POST /api/auth/login` - Login and get JWT token

### **Dashboard**
- `GET /api/superadmin/dashboard` - System dashboard metrics

### **Cost Analytics**
- `GET /api/superadmin/costs/platform?days=30` - Platform cost summary
- `GET /api/superadmin/costs/background-agents?days=30` - BG agent costs

### **User Management**
- `GET /api/superadmin/users` - Get all users
- `GET /api/superadmin/users/:userId` - Get user details
- `PATCH /api/superadmin/users/:userId/plan` - Update user plan
- `PATCH /api/superadmin/users/:userId/quota` - Update user quota
- `PATCH /api/superadmin/users/:userId/status` - Ban/Unban user

### **Background Agents**
- `GET /api/superadmin/background-agents` - Get all BG agents
- `GET /api/superadmin/background-agents/jobs?limit=50` - Get job history
- `POST /api/superadmin/background-agents/:agentId/trigger` - Manually trigger agent

All endpoints require:
- `Authorization: Bearer <JWT_TOKEN>` header
- User must have `isSuperAdmin: true` in database

---

## 🔐 Security

### **Middleware Protection:**
- `superadminAuth` middleware on all `/api/superadmin/*` routes
- Verifies JWT token validity
- Checks `isSuperAdmin` flag from database
- Returns 403 Forbidden if not authorized

### **Frontend Protection:**
- `ProtectedRoute` component wraps all protected pages
- Verifies token on component mount
- Auto-redirects to `/login` if unauthorized
- Loading state during verification

---

## 🎨 Tech Stack

- **Framework:** Next.js 14 (App Router)
- **Language:** TypeScript
- **State Management:** React Query (TanStack Query)
- **Styling:** Tailwind CSS
- **Charts:** Recharts
- **Icons:** Lucide React
- **HTTP Client:** Axios

---

## 📊 Usage Examples

### **1. Login as SuperAdmin**

```typescript
// Navigate to http://localhost:3000
// Enter the email and password you set when running createSuperAdmin
```

### **2. View Platform Costs**

```typescript
// Go to Analytics page
// Select time range (7/30/90 days)
// View bar/pie charts
// Check service breakdown
```

### **3. Manage User**

```typescript
// Go to Users page
// Search for user email
// Click "Edit Plan" → Change FREE/PRO/TEAM
// Click "Edit Quota" → Adjust limits
// Click "Ban" → Deactivate user
```

### **4. Monitor Background Agents**

```typescript
// Go to Background Agents page
// View active agents list
// Check job history
// Click "Trigger" → Manually run agent
```

---

## 🐛 Troubleshooting

### **Issue: 403 Forbidden on API calls**
- **Solution:** Ensure user has `isSuperAdmin: true` in database
- **Check:** Run SQL query: `SELECT * FROM users WHERE "isSuperAdmin" = true;`

### **Issue: Redirects to login immediately**
- **Solution:** Token might be expired or invalid
- **Fix:** Clear localStorage and re-login

### **Issue: Background agents not loading**
- **Solution:** Ensure `BackgroundAgent` model is registered in TypeORM
- **Check:** Backend logs for database connection errors

---

## 📝 SQL Queries

### **Check SuperAdmins:**

```sql
SELECT id, email, name, "isSuperAdmin", "isActive" 
FROM users 
WHERE "isSuperAdmin" = true;
```

### **Create New SuperAdmin:**

```sql
UPDATE users 
SET "isSuperAdmin" = true 
WHERE email = 'your-email@example.com';
```

### **Remove SuperAdmin Access:**

```sql
UPDATE users 
SET "isSuperAdmin" = false 
WHERE email = 'user-email@example.com';
```

---

## 🚀 Production Deployment

### **1. Build for Production**

```bash
cd superadmin
npm run build
npm start
```

### **2. Environment Variables**

```env
# Production .env.local
NEXT_PUBLIC_API_URL=https://api.emotix.com/api
NODE_ENV=production
```

### **3. Security Checklist**

- [ ] Use HTTPS for API communication
- [ ] Enable rate limiting on backend
- [ ] Rotate JWT secret keys regularly
- [ ] Monitor failed login attempts
- [ ] Implement IP whitelisting (optional)
- [ ] Enable audit logging for admin actions

---

## 📈 Future Enhancements

- [ ] Audit log viewer (admin action history)
- [ ] Email notification system for critical events
- [ ] Export reports (CSV/PDF)
- [ ] Advanced user search & filters
- [ ] Real-time WebSocket updates
- [ ] Multi-factor authentication (MFA)
- [ ] Role-based access control (RBAC)
- [ ] System health alerts & notifications

---

## 📞 Support

For technical support or issues:
- Email: admin@emotix.com
- Documentation: `/docs/superadmin`
- Backend Logs: `backend/logs/`

---

**Last Updated:** October 29, 2025  
**Version:** 1.0.0  
**Status:** ✅ Production Ready

