# Mojito People HRMS

<div align="center">

![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)
![License](https://img.shields.io/badge/license-ISC-green.svg)
![Node](https://img.shields.io/badge/node-18%2B-brightgreen.svg)
![React](https://img.shields.io/badge/react-19.1.1-blue.svg)

**A comprehensive Human Resources Management System (HRMS) built with React, Node.js, and Supabase**

[Features](#-features) • [Quick Start](#-quick-start) • [Documentation](#-documentation) • [Deployment](#-deployment) • [Contributing](#-contributing)

</div>
<!-- CI/CD test -->
---

## 📋 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Quick Start](#-quick-start)
- [Installation](#-installation)
- [Environment Variables](#-environment-variables)
- [Database Setup](#-database-setup)
- [Local Development](#-local-development)
- [API Documentation](#-api-documentation)
- [Deployment](#-deployment)
- [Security](#-security)
- [Testing](#-testing)
- [Troubleshooting](#-troubleshooting)
- [Contributing](#-contributing)
- [License](#-license)

---

## 🎯 Overview

**Mojito People** is a modern, full-featured HRMS platform designed to streamline human resource operations for teams of all sizes. Built with modern web technologies, it provides role-based access control, comprehensive employee onboarding, real-time time tracking, task management, leave management, and detailed people management features.

### Why Mojito People?

- ✅ **Complete Employee Lifecycle Management** - From onboarding to daily operations
- ✅ **Role-Based Access Control** - Secure multi-role system (Admin, HR, Manager, Employee)
- ✅ **Modern Tech Stack** - React 19, Node.js, Supabase, TypeScript
- ✅ **Comprehensive Onboarding** - Multi-step employee onboarding with document management
- ✅ **Real-Time Tracking** - Time logs, attendance, and timesheet management
- ✅ **Responsive Design** - Beautiful UI built with Tailwind CSS
- ✅ **Secure & Scalable** - Built on Supabase with Row Level Security




## ✨ Key Features

### 👥 Employee Management

#### Employee Onboarding
- **Multi-Step Onboarding Process**:
  1. **Personal Information** - Name, DOB, gender, marital status, contact details
  2. **Contact & Address** - Permanent and communication addresses with validation
  3. **Job Details** - Department, designation, role, work location, reporting manager
  4. **Offer Details** - Offer letter, joining letter, NDA document uploads
  5. **Background Verification** - Last payslip, references, previous employment history
  6. **Review & Submit** - Comprehensive review before submission

- **Default Password System** - New employees receive default password "1234" (no email required)
- **First Login Flow** - Password change prompt on first login
- **Personal Information Review** - Employees review HR-entered personal information
- **Bank & Tax Details** - PAN (required), Aadhaar (optional, masked), bank account information
- **Emergency & Nominee Details** - Emergency contacts and insurance nominees
- **Consent & Acknowledgement** - Policy acknowledgements with e-signature support
- **Welcome Animation** - Completion celebration

#### Profile Management
- **Comprehensive Profiles** - View and edit personal information
- **Address Management** - Separate fields for permanent and communication addresses
- **Role-Based Editing** - Employees can edit personal info; HR/Admin can edit job details
- **Document Management** - Upload and manage employee documents

### ⏰ Time Tracking & Attendance

- **Daily Clock In/Out** - One login per day (resets at 12 AM)
- **Daily Planning Questions** - Plan today, blockers, Asana updates
- **Time Logs** - Automatic hour calculation and timesheet generation
- **Attendance Dashboard** - Real-time attendance tracking for staff
- **Timesheet Reports** - Daily and date-range timesheet views
- **Check-ins** - Daily attendance check-ins with notes

### 📋 Task Management

- **Task Creation** - Create tasks with priority, due dates, and descriptions
- **Task Assignment** - Assign tasks to team members
- **Status Tracking** - Track task progress (pending, in progress, completed)
- **Time Logging** - Log time spent on tasks
- **Task Filtering** - Filter by status, priority, assignee

### 🏖️ Leave Management

- **Leave Requests** - Request leave with calendar view
- **Leave Types** - Vacation, sick leave, personal leave, etc.
- **Approval Workflow**:
  - Employees with managers → Request sent to Manager
  - Employees without managers → Request sent to HR
  - Managers → Request sent to HR
  - HR → Request sent to Admin
- **Leave Calendar** - Visual calendar of leave requests
- **Leave Approval** - HR and Managers can approve/reject requests
- **Pending Alerts** - Red tint for leave requests pending >5 days
- **Confirmation Popups** - Clear indication of where requests are sent

### 👨‍💼 People Management (HR/Admin)

- **Employee Directory** - View all employees with search and filters
- **Employee Details** - Comprehensive employee information view:
  - Personal information
  - Job details
  - Bank & tax details
  - Emergency contacts
  - Nominees
  - Consent & acknowledgements
  - Offer documents
  - Background verification
- **Role Management** - Assign and update user roles
- **Department Management** - Manage departments and designations
- **Profile Change Requests** - Review and approve employee profile change requests
- **Invite Employees** - Invite new employees via email

### 📊 Dashboard & Reports

- **Personalized Dashboard** - Role-specific dashboard views
- **Statistics** - Time logs, tasks, leave requests summary
- **Pending Approvals** - Quick access to pending leave requests
- **Attendance Overview** - Today's attendance summary
- **Recent Activity** - Recent time logs and tasks

### 🔐 Security & Access Control

- **Role-Based Access Control (RBAC)**:
  - **Admin** - Full system access
  - **HR** - People management, leave approval, attendance
  - **Manager** - Team management, leave approval, attendance
  - **Employee** - Personal profile, time tracking, tasks, leave requests

- **Authentication**:
  - Supabase Auth integration
  - Secure session management
  - Password change on first login
  - No email verification required (for onboarding)

- **Data Security**:
  - Row Level Security (RLS) policies
  - Sensitive data masking (Aadhaar)
  - Secure API endpoints
  - CORS protection

---

## 🛠 Tech Stack

### Frontend

| Technology | Version | Purpose |
|------------|---------|---------|
| **React** | 19.1.1 | UI library |
| **TypeScript** | 4.9.5 | Type safety |
| **React Router** | 7.8.1 | Client-side routing |
| **Tailwind CSS** | 3.4.17 | Utility-first CSS framework |
| **Supabase JS** | 2.55.0 | Authentication and database client |
| **React Hot Toast** | 2.6.0 | Toast notifications |
| **Date-fns** | 4.1.0 | Date manipulation |
| **Lucide React** | 0.540.0 | Icon library |
| **Material-UI** | 7.3.6 | UI components |

### Backend

| Technology | Version | Purpose |
|------------|---------|---------|
| **Node.js** | 18+ | Runtime environment |
| **Express** | 5.1.0 | Web framework |
| **Supabase JS** | 2.56.0 | Database client |
| **Helmet** | 8.1.0 | Security middleware |
| **CORS** | 2.8.5 | Cross-origin resource sharing |
| **Rate Limiting** | 6.11.2 | API rate limiting |
| **Compression** | 1.8.1 | Response compression |
| **Joi** | 18.0.1 | Data validation |

### Database & Infrastructure

- **Supabase** - PostgreSQL database with authentication
- **Row Level Security (RLS)** - Database-level security policies
- **Render** - Backend hosting platform
- **Vercel** - Frontend hosting platform

---

## 🏗 Architecture

### System Architecture

```
┌─────────────────┐         ┌─────────────────┐
│   React Frontend│◄───────►│  Express Backend│
│   (Vercel)      │  HTTPS  │   (Render)      │
└─────────────────┘         └────────┬────────┘
         │                            │
         │                            │
         ▼                            ▼
┌─────────────────┐         ┌─────────────────┐
│  Supabase Auth   │         │  Supabase DB    │
│  (Authentication)│         │  (PostgreSQL)   │
└─────────────────┘         └─────────────────┘
```

### Project Structure

```
mojito-people/
├── backend/                    # Backend API server
│   ├── src/
│   │   ├── lib/
│   │   │   └── supabase.js    # Supabase client configuration
│   │   ├── middleware/
│   │   │   ├── auth.js        # Authentication middleware
│   │   │   └── requireRole.js # Role-based access control
│   │   └── routes/
│   │       ├── attendance.js  # Attendance endpoints
│   │       ├── checkins.js    # Check-ins endpoints
│   │       ├── leave.js       # Leave management endpoints
│   │       ├── me.js          # Current user profile endpoints
│   │       ├── people.js      # People management endpoints
│   │       ├── reimbursements.js # Reimbursement endpoints
│   │       ├── tasks.js       # Task management endpoints
│   │       ├── timeLogs.js    # Time tracking endpoints
│   │       └── timesheet.js   # Timesheet endpoints
│   ├── package.json
│   └── server.js              # Express server entry point
│
├── frontend/                   # React frontend application
│   ├── public/                 # Static assets
│   ├── src/
│   │   ├── components/         # Reusable React components
│   │   │   ├── Layout.tsx      # Main layout component
│   │   │   ├── RoleGate.tsx    # Role-based component protection
│   │   │   ├── PasswordChangePrompt.tsx
│   │   │   ├── PersonalInfoReviewPrompt.tsx
│   │   │   ├── BankTaxDetailsPrompt.tsx
│   │   │   ├── EmergencyNomineeDetailsPrompt.tsx
│   │   │   ├── ConsentAcknowledgementPrompt.tsx
│   │   │   └── WelcomeAnimation.tsx
│   │   ├── context/
│   │   │   └── AuthProvider.tsx # Authentication context
│   │   ├── lib/
│   │   │   ├── supabase.ts    # Supabase client
│   │   │   ├── api.ts         # API utilities
│   │   │   └── toast.ts       # Toast notifications
│   │   ├── pages/              # Page components
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── TimePage.tsx
│   │   │   ├── TasksPage.tsx
│   │   │   ├── LeavePage.tsx
│   │   │   ├── LeaveManagementPage.tsx
│   │   │   ├── PeoplePage.tsx
│   │   │   ├── EmployeeDetailPage.tsx
│   │   │   ├── OnboardingPage.tsx
│   │   │   ├── ProfilePage.tsx
│   │   │   └── Login.tsx
│   │   ├── App.tsx             # Root component
│   │   └── index.tsx           # Entry point
│   ├── package.json
│   └── tailwind.config.js      # Tailwind configuration
│
├── supabase-schema.sql         # Database schema and migrations
├── vercel.json                 # Vercel deployment configuration
└── README.md                   # This file
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18.0.0 or higher
- **npm** 10.0.0 or higher
- **Git** for version control
- **Supabase Account** - [Sign up here](https://supabase.com)
- **Vercel Account** (for frontend deployment) - [Sign up here](https://vercel.com)
- **Render Account** (for backend deployment) - [Sign up here](https://render.com)

### 5-Minute Setup

#### Option 1: Docker (Recommended)

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/mojito-people.git
   cd mojito-people
   ```

2. **Set up Supabase**
   - Create a new Supabase project
   - Copy your project URL and API keys
   - Run the database schema from `supabase-schema.sql`

3. **Configure environment variables**
   - Backend: Create `backend/.env` with Supabase credentials
   - Frontend: Create `frontend/.env` with Supabase credentials

4. **Start with Docker**
   ```bash
   # Production build
   docker-compose up --build
   
   # Or development build (with hot reload)
   docker-compose -f docker-compose.dev.yml up --build
   ```

5. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000

   See [DOCKER.md](./DOCKER.md) for detailed Docker instructions.

#### Option 2: Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/mojito-people.git
   cd mojito-people
   ```

2. **Set up Supabase**
   - Create a new Supabase project
   - Copy your project URL and API keys
   - Run the database schema from `supabase-schema.sql`

3. **Configure environment variables**
   - Backend: Create `backend/.env` with Supabase credentials
   - Frontend: Create `frontend/.env` with Supabase credentials

4. **Install dependencies**
   ```bash
   # Backend
   cd backend && npm install && cd ..
   
   # Frontend
   cd frontend && npm install && cd ..
   ```

5. **Start development servers**
   ```bash
   # Terminal 1 - Backend
   cd backend && npm run dev
   
   # Terminal 2 - Frontend
   cd frontend && npm start
   ```

6. **Access the application**
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000

---

## 🐳 Docker

Mojito People includes full Docker support for both development and production environments.

### Quick Start with Docker

```bash
# Production
docker-compose up --build

# Development (with hot reload)
docker-compose -f docker-compose.dev.yml up --build
```

### Features

- ✅ **Production-ready** multi-stage builds
- ✅ **Development mode** with hot reload
- ✅ **Nginx** for frontend serving (production)
- ✅ **Health checks** for both services
- ✅ **Volume mounting** for development
- ✅ **Network isolation** between services

For detailed Docker documentation, see [DOCKER.md](./DOCKER.md).

---

## 📦 Installation

### Step-by-Step Installation

#### 1. Clone the Repository

```bash
git clone https://github.com/yourusername/mojito-people.git
cd mojito-people
```

#### 2. Install Frontend Dependencies

```bash
cd frontend
npm install
```

#### 3. Install Backend Dependencies

```bash
cd ../backend
npm install
```

---

## 🔐 Environment Variables

### Backend Environment Variables

Create a `.env` file in the `backend/` directory:

```env
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
SUPABASE_ANON_KEY=your-anon-key

# Server Configuration
NODE_ENV=development
PORT=5000
CORS_ORIGIN=http://localhost:3000

# Production (for Render)
# CORS_ORIGIN=https://your-frontend.vercel.app
```

**Where to find Supabase keys:**
1. Go to your Supabase project dashboard
2. Navigate to Settings → API
3. Copy:
   - `URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role secret` → `SUPABASE_SERVICE_KEY` (⚠️ Keep this secret!)

### Frontend Environment Variables

Create a `.env` file in the `frontend/` directory:

```env
# Supabase Configuration
REACT_APP_SUPABASE_URL=https://your-project.supabase.co
REACT_APP_SUPABASE_ANON_KEY=your-anon-key

# Backend API URL
REACT_APP_API_URL=http://localhost:5000/api
# For production: REACT_APP_API_URL=https://your-backend.onrender.com/api
```

### Environment Variables for Deployment

#### Vercel (Frontend)

Set these in your Vercel project settings (Project Settings → Environment Variables):

- `REACT_APP_SUPABASE_URL`
- `REACT_APP_SUPABASE_ANON_KEY`
- `REACT_APP_API_URL` (your Render backend URL)

#### Render (Backend)

Set these in your Render service environment variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_KEY`
- `SUPABASE_ANON_KEY`
- `CORS_ORIGIN` (comma-separated list of allowed origins)
- `NODE_ENV=production`
- `PORT` (automatically set by Render)

---

## 🗄 Database Setup

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Wait for the project to be fully provisioned (usually 2-3 minutes)
3. Note down your project URL and API keys

### 2. Run Database Schema

1. Open the Supabase SQL Editor
2. Copy the contents of `supabase-schema.sql`
3. Execute the SQL script

This will create:
- ✅ All necessary tables (`profiles`, `time_logs`, `tasks`, `leave_requests`, etc.)
- ✅ Row Level Security (RLS) policies
- ✅ Indexes for performance
- ✅ Triggers for automatic timestamp updates
- ✅ Functions for business logic
- ✅ Onboarding-related fields (bank details, emergency contacts, nominees, consent)

### 3. Optional: Run Additional Migrations

> **Lime Board engagement flags**  
> If your project was provisioned before November 2025, run the helper script in `backend/sql/20250121_add_announcement_flags.sql` inside the Supabase SQL Editor. This adds the required `allow_comments` and `allow_reactions` columns used by the Announcements (Lime Board) feature.

> **Lime Board comment/reaction tables**  
> Some older environments are also missing the `announcement_comments` and `announcement_reactions` tables. Run `backend/sql/20250121_create_announcement_engagement.sql` if the `/api/announcements` endpoint complains about those tables not existing.

> **Client Directory (CRM-lite)**  
> To enable the Client Directory feature, run `backend/sql/20250122_create_client_directory.sql` and create a Supabase Storage bucket named `client-assets` (public) for logos and brand kit uploads.

> **Security Fixes (RLS and Views)**  
> If Supabase Security Advisor reports RLS issues, run `backend/migrations/fix_rls_security_issues.sql` in the Supabase SQL Editor. This enables RLS on tables that have policies but RLS was disabled, and removes SECURITY DEFINER from views for better security.

> **Function Search Path Security**  
> If Security Advisor reports function search_path warnings, run `backend/migrations/fix_function_search_path.sql` in the Supabase SQL Editor. This sets explicit search_path for all functions to prevent search_path injection vulnerabilities.

> **Other Security Warnings (Configuration)**  
> Some security warnings require configuration changes in the Supabase Dashboard:
> - **Auth OTP Long Expiry**: Go to Authentication > Settings > Email Auth, set OTP expiry to < 1 hour
> - **Leaked Password Protection**: Go to Authentication > Settings > Password, enable "Leaked Password Protection"
> - **PostgreSQL Version**: Go to Project Settings > Database, upgrade to the latest PostgreSQL version

### 4. Verify Setup

After running the schema, verify:
- Tables are created in the `public` schema
- RLS is enabled on all tables
- Policies are created correctly
- Functions and triggers are in place
- Test a simple query: `SELECT * FROM profiles LIMIT 1;`

---

## 💻 Local Development

### Start Backend Server

```bash
cd backend
npm start
# Or for development with auto-reload:
npm run dev
```

The backend will run on `http://localhost:5000`

### Start Frontend Development Server

```bash
cd frontend
npm start
```

The frontend will run on `http://localhost:3000` and automatically open in your browser.

### Development Workflow

1. **Backend API**: Runs on port 5000
2. **Frontend**: Runs on port 3000
3. **Hot Reload**: Both servers support hot reload during development
4. **API Proxy**: Frontend calls backend API at `http://localhost:5000/api`

### Health Check

Verify both servers are running:

```bash
# Backend health check
curl http://localhost:5000/healthz

# Should return: {"ok":true,"env":"development"}
```

### Development Tips

- Use browser DevTools for debugging
- Check Network tab for API calls
- Use React DevTools for component inspection
- Check Supabase dashboard for database queries
- Use `console.log` strategically (remove before production)

---

## 📚 API Documentation

### Authentication

All API endpoints (except `/healthz`) require authentication via Bearer token:

```http
Authorization: Bearer <supabase_access_token>
```

### Base URL

- **Local**: `http://localhost:5000/api`
- **Production**: `https://your-backend.onrender.com/api`

### Key Endpoints

#### Health Check
```http
GET /healthz
```
No authentication required. Returns server status.

#### Current User Profile

```http
GET /api/me
```
Returns the authenticated user's profile including role, department, and all profile fields.

```http
PATCH /api/me
Content-Type: application/json

{
  "full_name": "John Doe",
  "department": "Engineering",
  "position": "Software Engineer"
}
```

#### Employee Onboarding

```http
POST /api/people/onboard
Content-Type: application/json

{
  "email": "employee@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "department": "Engineering",
  "designation": "Software Engineer",
  "role": "employee",
  // ... other onboarding fields
}
```

Creates a new employee with default password "1234" (no email sent).

#### Time Logs

```http
GET /api/time-logs
```
Returns all time logs for the authenticated user. Staff can see all logs.

```http
POST /api/time-logs
Content-Type: application/json

{
  "clock_in": "2024-01-15T09:00:00Z",
  "notes": "Starting work",
  "plan_today": "Work on feature X",
  "asana_updated": true,
  "blockers": "None"
}
```

**Note**: Only one login per day allowed (resets at 12 AM).

#### Leave Requests

```http
GET /api/leave?status=pending
```
Returns leave requests. Employees see their own, staff see all.

```http
POST /api/leave
Content-Type: application/json

{
  "leave_type": "vacation",
  "start_date": "2024-02-01",
  "end_date": "2024-02-05",
  "total_days": 5,
  "reason": "Family vacation"
}
```

#### People Management (Staff Only)

```http
GET /api/people?q=search&role=employee&active=true
```
Returns list of people with search and filters.

```http
GET /api/people/:id
```
Returns comprehensive employee details including onboarding information.

```http
PATCH /api/people/:id/details
Content-Type: application/json

{
  "department": "Engineering",
  "designation": "Senior Software Engineer",
  "role": "manager"
}
```

### Error Responses

All endpoints may return error responses in this format:

```json
{
  "error": "Error message description"
}
```

Common HTTP status codes:
- `200` - Success
- `400` - Bad Request
- `401` - Unauthorized (missing or invalid token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `500` - Internal Server Error

For complete API documentation, see the inline comments in `backend/src/routes/`.

---

## 🚀 Deployment

### Frontend Deployment (Vercel)

1. **Connect Repository**
   - Go to [vercel.com](https://vercel.com)
   - Click "New Project"
   - Import your GitHub repository

2. **Configure Project Settings**
   - **IMPORTANT**: Set **Root Directory** to `frontend`
     - Click "Settings" → "General" → "Root Directory"
     - Select "frontend" from the dropdown
     - Click "Save"
   - Framework Preset: Create React App (auto-detected)
   - Build Command: `npm run build` (auto-detected)
   - Output Directory: `build` (auto-detected)

3. **Set Environment Variables**
   - Go to Project Settings → Environment Variables
   - Add:
     - `REACT_APP_SUPABASE_URL`
     - `REACT_APP_SUPABASE_ANON_KEY`
     - `REACT_APP_API_URL` (your Render backend URL)

4. **Deploy**
   - Click "Deploy"
   - Wait for build to complete
   - Your app will be live at `https://your-project.vercel.app`

**Note**: If you see "No such file or directory" errors, make sure the Root Directory is set to `frontend` in your Vercel project settings.

### Backend Deployment (Render)

1. **Create Web Service**
   - Go to [render.com](https://render.com)
   - Click "New" → "Web Service"
   - Connect your GitHub repository

2. **Configure Service**
   - Name: `mojito-people-backend` (or your preferred name)
   - Environment: Node
   - Build Command: `cd backend && npm install`
   - Start Command: `cd backend && npm start`
   - Root Directory: Leave as default

3. **Set Environment Variables**
   - Go to Environment section
   - Add:
     - `SUPABASE_URL`
     - `SUPABASE_SERVICE_KEY`
     - `SUPABASE_ANON_KEY`
     - `CORS_ORIGIN` = `https://your-frontend.vercel.app`
     - `NODE_ENV` = `production`

4. **Deploy**
   - Click "Create Web Service"
   - Render will automatically deploy your backend
   - Note your service URL: `https://your-service.onrender.com`

### Post-Deployment Checklist

- [ ] Frontend is accessible
- [ ] Backend health check works (`/healthz`)
- [ ] CORS is configured correctly
- [ ] Environment variables are set
- [ ] Users can log in
- [ ] API endpoints respond correctly
- [ ] Roles are loading properly
- [ ] Time tracking works
- [ ] Leave requests can be submitted
- [ ] Employee onboarding works
- [ ] File uploads work (if applicable)

---

## 🔒 Security

### Security Features

- **Row Level Security (RLS)** - Database-level access control
- **Role-Based Access Control** - Application-level permissions
- **Secure Authentication** - Supabase Auth with JWT tokens
- **CORS Protection** - Configured allowed origins
- **Rate Limiting** - API rate limiting to prevent abuse
- **Helmet.js** - Security headers middleware
- **Input Validation** - Joi validation for all inputs
- **Sensitive Data Masking** - Aadhaar numbers masked in UI
- **Secure Password Handling** - Default passwords require change on first login

### Security Best Practices

1. **Never commit `.env` files** - Use environment variables
2. **Keep service role key secret** - Only use in backend
3. **Use RLS policies** - Always enable Row Level Security
4. **Validate all inputs** - Use Joi or similar
5. **Use HTTPS** - Always in production
6. **Regular updates** - Keep dependencies updated
7. **Monitor logs** - Check for suspicious activity

---

## 🧪 Testing

### Run Frontend Tests

```bash
cd frontend
npm test
```

### Run Backend Tests

```bash
cd backend
npm test
```

### Manual Testing Checklist

#### Authentication
- [ ] User can log in
- [ ] User can log out
- [ ] Session persists on page refresh
- [ ] Protected routes redirect to login
- [ ] Password change on first login works

#### Employee Onboarding
- [ ] HR can onboard new employee
- [ ] Default password is set to "1234"
- [ ] No email is sent during onboarding
- [ ] All onboarding steps work correctly
- [ ] File uploads work (offer letter, NDA, etc.)
- [ ] Review step shows all entered information

#### Profile Management
- [ ] User can view their profile
- [ ] User can update personal information
- [ ] Employees cannot edit job details
- [ ] HR/Admin can edit employee details
- [ ] Address fields work correctly

#### Time Tracking
- [ ] User can log in (once per day)
- [ ] User can log out
- [ ] Time logs are displayed correctly
- [ ] Hours are calculated correctly
- [ ] Login resets at 12 AM

#### Tasks
- [ ] User can create tasks
- [ ] User can update task status
- [ ] Tasks are displayed correctly
- [ ] Task filtering works

#### Leave Management
- [ ] User can request leave
- [ ] Confirmation popup shows correct recipient
- [ ] Staff can approve/reject leave
- [ ] Leave calendar displays correctly
- [ ] Pending >5 days shows red tint

#### People Management (Staff)
- [ ] Staff can view all people
- [ ] Staff can invite new users
- [ ] Staff can update user roles
- [ ] Staff can view comprehensive employee details
- [ ] Profile change requests work

---

## 🔧 Troubleshooting

### Common Issues

#### Roles Not Loading

**Problem**: User roles don't display in the sidebar or profile.

**Solutions**:
1. Verify the `/api/me` endpoint returns the `role` field
2. Check browser console for errors
3. Verify Supabase RLS policies are set up correctly
4. Ensure backend is using `req.admin` in `/api/me` endpoint

#### CORS Errors

**Problem**: Frontend can't communicate with backend.

**Solutions**:
1. Ensure `CORS_ORIGIN` includes your frontend URL
2. Check backend allows your frontend origin
3. Verify environment variables are set correctly
4. Check browser console for specific CORS error

#### Authentication Issues

**Problem**: Users can't log in or session expires quickly.

**Solutions**:
1. Verify Supabase project is active
2. Check `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` are correct
3. Ensure Supabase Auth is enabled in your project
4. Check Supabase dashboard for auth configuration
5. Clear browser cache and cookies

#### Database Connection Errors

**Problem**: Backend can't connect to Supabase.

**Solutions**:
1. Verify `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` are correct
2. Check Supabase project is active and not paused
3. Verify network connectivity
4. Check Supabase dashboard for service status
5. Verify service role key has correct permissions

#### Build Failures on Vercel

**Problem**: Frontend build fails on Vercel.

**Solutions**:
1. Ensure all environment variables are set in Vercel
2. Check build logs for specific errors
3. Verify `vercel.json` configuration is correct
4. Ensure Node.js version is compatible (18+)
5. Check that Root Directory is set to `frontend`

#### Module Not Found Errors

**Problem**: Backend can't find route modules.

**Solutions**:
1. Clear `node_modules` and reinstall:
   ```bash
   cd backend
   rm -rf node_modules package-lock.json
   npm install
   ```
2. Verify file paths in `server.js` are correct
3. Ensure all route files exist in `backend/src/routes/`

#### Onboarding Issues

**Problem**: Employee onboarding fails or doesn't work correctly.

**Solutions**:
1. Verify all required database columns exist
2. Check Supabase logs for errors
3. Verify file upload permissions in Supabase Storage
4. Check that default password is being set correctly
5. Verify email confirmation is disabled in Supabase Auth settings

### Getting Help

If you encounter issues not covered here:

1. Check the [Issues](https://github.com/yourusername/mojito-people/issues) page
2. Review Supabase documentation: [supabase.com/docs](https://supabase.com/docs)
3. Review Vercel documentation: [vercel.com/docs](https://vercel.com/docs)
4. Review Render documentation: [render.com/docs](https://render.com/docs)
5. Open a new issue with:
   - Description of the problem
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment details (OS, Node version, etc.)
   - Error messages/logs

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. **Fork the repository**
2. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```
3. **Make your changes**
   - Follow existing code style
   - Add comments for complex logic
   - Update documentation if needed
4. **Test thoroughly**
   - Test your changes locally
   - Ensure no breaking changes
   - Update tests if applicable
5. **Commit your changes**
   ```bash
   git commit -m "Add: your feature description"
   ```
6. **Push to the branch**
   ```bash
   git push origin feature/your-feature-name
   ```
7. **Open a Pull Request**
   - Provide a clear description
   - Reference any related issues
   - Request review from maintainers

### Code Style Guidelines

- Use ESLint and Prettier for code formatting
- Follow TypeScript best practices
- Write meaningful commit messages
- Add comments for complex logic
- Maintain consistent code style
- Use meaningful variable and function names
- Keep functions small and focused
- Write self-documenting code

### Commit Message Format

```
<type>: <description>

[optional body]

[optional footer]
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Test additions/changes
- `chore`: Maintenance tasks

---

## 📝 License

This project is licensed under the ISC License.

---

## 🙏 Acknowledgments

- [Supabase](https://supabase.com) for authentication and database
- [React](https://reactjs.org) for the UI library
- [Tailwind CSS](https://tailwindcss.com) for styling
- [Vercel](https://vercel.com) for frontend hosting
- [Render](https://render.com) for backend hosting
- [Lucide](https://lucide.dev) for icons

---

## 📧 Contact & Support

For questions or support:
- Open an issue on [GitHub](https://github.com/yourusername/mojito-people/issues)
- Check the [Documentation](#-documentation) section
- Review [Troubleshooting](#-troubleshooting) guide

---

<div align="center">

**Made with ❤️ by the Mojito People team**

[⬆ Back to Top](#mojito-people-hrms)

</div>
