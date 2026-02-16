import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useNavigate, useMatch } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { clearAuth } from '../lib/authStorage';
import {
  LayoutDashboard,
  Clock,
  Calendar,
  User,
  Calendar as CalendarIcon,
  Users,
  UserPlus,
  ClipboardCheck,
  Sparkles,
  Bug,
  Sun,
  Moon,
  Building2,
  Shield,
  DollarSign,
  Hourglass,
  TreePalm,
  Citrus,
  Table,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  Settings,
  Receipt,
  CheckCircle2,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ListTodo,
  Network,
} from 'lucide-react'; // Icons updated: Hourglass for Timeflow, TreePalm for Leave

import { initDarkMode, setDarkMode, isDark, type DarkMode } from '../lib/darkMode';
import BugReportButton from './BugReportButton';
import GuidebookButton from './GuidebookButton';
import NotificationBell from './NotificationBell';
import { useOffline } from '../hooks/useOffline';
import OfflineIndicator from './OfflineIndicator';
import PasswordChangePrompt from './PasswordChangePrompt';
import PersonalInfoReviewPrompt from './PersonalInfoReviewPrompt';
import BankTaxDetailsPrompt from './BankTaxDetailsPrompt';
import EmergencyNomineeDetailsPrompt from './EmergencyNomineeDetailsPrompt';
import ConsentAcknowledgementPrompt from './ConsentAcknowledgementPrompt';
import WelcomeAnimation from './WelcomeAnimation';
import { API_URL } from '../lib/api';

function NavItem({
  to,
  icon: Icon,
  children,
  collapsed = false,
}: {
  to: string;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  collapsed?: boolean;
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 0, y: 0 });
  const [tooltipOnLeft, setTooltipOnLeft] = useState(false);
  const match = useMatch({ path: to, end: to === '/' });
  const isActive = !!match;

  // Prefetch route on hover for faster navigation
  const handleMouseEnter = (e: React.MouseEvent) => {
    // React Router will automatically prefetch on hover in newer versions
    // For explicit prefetching, we can preload the route module
    if (to !== window.location.pathname) {
      // Trigger route prefetching by creating a link element
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = to;
      document.head.appendChild(link);
    }

    // Show tooltip when collapsed
    if (collapsed) {
      const rect = e.currentTarget.getBoundingClientRect();
      // Calculate position to the right of the sidebar item
      const x = rect.right + 8;
      const y = rect.top + rect.height / 2;

      // Ensure tooltip stays within viewport bounds
      const tooltipWidth = 150; // Approximate tooltip width
      const tooltipHeight = 30; // Approximate tooltip height
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let finalX = x;
      let finalY = y;
      let onLeft = false;

      // If tooltip would overflow right edge, position it to the left instead
      if (x + tooltipWidth > viewportWidth - 16) {
        finalX = rect.left - tooltipWidth - 8;
        onLeft = true;
      }

      // Ensure tooltip doesn't overflow top/bottom
      if (y - tooltipHeight / 2 < 16) {
        finalY = tooltipHeight / 2 + 16;
      } else if (y + tooltipHeight / 2 > viewportHeight - 16) {
        finalY = viewportHeight - tooltipHeight / 2 - 16;
      }

      setTooltipPosition({
        x: finalX,
        y: finalY,
      });
      setTooltipOnLeft(onLeft);
      setShowTooltip(true);
    }
  };

  const handleMouseLeave = () => {
    if (collapsed) {
      setShowTooltip(false);
    }
  };

  return (
    <>
      <div className="relative" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
        <NavLink
          to={to}
          end
          className={({ isActive }) =>
            [
              'flex items-center gap-3 px-4 py-4 text-slate-700 transition-colors hover:bg-slate-50',
              isActive ? 'bg-brand-50 text-brand-700 font-semibold border-l-2 border-brand-600' : '',
              collapsed ? 'justify-center' : '',
            ].join(' ')
          }
        >
          {Icon && <Icon className={`h-6 w-6 shrink-0 transition-colors ${isActive ? 'text-accent-600' : ''}`} />}
          {!collapsed && <span className="whitespace-nowrap text-base">{children}</span>}
        </NavLink>
      </div>
      {collapsed && showTooltip && createPortal(
        <div
          className="fixed z-[100] rounded-lg bg-slate-900 px-2 py-1.5 text-xs text-white shadow-lg pointer-events-none"
          style={{
            left: `${tooltipPosition.x}px`,
            top: `${tooltipPosition.y}px`,
            transform: 'translateY(-50%)',
          }}
        >
          {children}
          {/* Tooltip arrow - positioned on right when tooltip is on left, on left when tooltip is on right */}
          {tooltipOnLeft ? (
            <div
              className="absolute left-full top-1/2 h-0 w-0 -translate-y-1/2 border-4 border-transparent border-l-slate-900"
            />
          ) : (
            <div
              className="absolute right-full top-1/2 h-0 w-0 -translate-y-1/2 border-4 border-transparent border-r-slate-900"
            />
          )}
        </div>,
        document.body
      )}
    </>
  );
}

export default function Layout() {
  const navigate = useNavigate();
  const { profile, authReady, session } = useAuth();
  const role = profile?.role || 'employee';
  const isStaff = ['admin', 'hr', 'manager'].includes(role);
  const isFounder = profile?.email?.toLowerCase().includes('founder') || role === 'admin';
  const isAccounts = profile?.department?.toLowerCase().includes('account') || false;
  const isManager = ['admin', 'hr', 'manager'].includes(role);
  const canViewBillables = isFounder || isAccounts || isManager;
  const [theme, setTheme] = useState<DarkMode>('system');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [expandedSection, setExpandedSection] = useState<'general' | 'admin'>('general');
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false);
  const [showPersonalInfoReview, setShowPersonalInfoReview] = useState(false);
  const [showBankTaxDetails, setShowBankTaxDetails] = useState(false);
  const [showEmergencyNominee, setShowEmergencyNominee] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [welcomeMarkedAsSeen, setWelcomeMarkedAsSeen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = localStorage.getItem('mojito_sidebar_collapsed');
    return saved === 'true';
  });

  // Monitor offline status
  useOffline();

  // Save sidebar collapsed state to localStorage
  useEffect(() => {
    localStorage.setItem('mojito_sidebar_collapsed', sidebarCollapsed.toString());
  }, [sidebarCollapsed]);

  const toggleSidebar = () => {
    setSidebarCollapsed(!sidebarCollapsed);
  };

  // Check if user needs to see password change prompt on first login
  useEffect(() => {
    if (authReady && profile && profile.has_seen_change_password_prompt === false) {
      // Small delay to ensure page is loaded
      const timer = setTimeout(() => {
        setShowPasswordPrompt(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [authReady, profile]);

  // Check if employee needs to review personal information
  useEffect(() => {
    if (
      authReady &&
      profile &&
      profile.role === 'employee' &&
      (profile as any).has_reviewed_personal_info === false
    ) {
      // Show after password prompt is dismissed (if it was shown) or after a delay
      const timer = setTimeout(() => {
        if (!showPasswordPrompt) {
          setShowPersonalInfoReview(true);
        }
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [authReady, profile, showPasswordPrompt]);

  // Show personal info review after password prompt is dismissed
  useEffect(() => {
    if (!showPasswordPrompt && profile && profile.role === 'employee' && (profile as any).has_reviewed_personal_info === false) {
      const timer = setTimeout(() => {
        setShowPersonalInfoReview(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [showPasswordPrompt, profile]);

  // Show bank/tax details prompt after personal info review is completed
  useEffect(() => {
    if (
      authReady &&
      profile &&
      profile.role === 'employee' &&
      (profile as any).has_reviewed_personal_info === true &&
      !showPersonalInfoReview &&
      !showPasswordPrompt
    ) {
      // Check if bank/tax details are incomplete (PAN is required)
      const personalInfo = profile as any;
      const hasIncompleteBankTax = !personalInfo?.pan;

      if (hasIncompleteBankTax) {
        const timer = setTimeout(() => {
          setShowBankTaxDetails(true);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [authReady, profile, showPersonalInfoReview, showPasswordPrompt]);

  // Show bank/tax details after personal info review is dismissed
  useEffect(() => {
    if (
      !showPersonalInfoReview &&
      !showPasswordPrompt &&
      profile &&
      profile.role === 'employee' &&
      (profile as any).has_reviewed_personal_info === true
    ) {
      const personalInfo = profile as any;
      const hasIncompleteBankTax = !personalInfo?.pan;

      if (hasIncompleteBankTax) {
        const timer = setTimeout(() => {
          setShowBankTaxDetails(true);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [showPersonalInfoReview, showPasswordPrompt, profile]);

  // Check onboarding completion status
  const checkOnboardingComplete = () => {
    if (!profile || profile.role !== 'employee') return false;
    const personalInfo = profile as any;

    // Onboarding is complete when PAN, at least one emergency contact, and consent are provided
    const hasPAN = !!personalInfo?.pan;
    const hasEmergencyContact = personalInfo?.emergency_contacts &&
      Array.isArray(personalInfo.emergency_contacts) &&
      personalInfo.emergency_contacts.length > 0 &&
      personalInfo.emergency_contacts.some((contact: any) =>
        contact.name && contact.relationship && contact.phone && contact.email
      );
    const hasConsent = personalInfo?.policy_acknowledged &&
      personalInfo?.terms_accepted &&
      personalInfo?.data_consent;

    return hasPAN && hasEmergencyContact && hasConsent;
  };

  // Show emergency/nominee details after bank/tax details are completed
  useEffect(() => {
    if (
      !showBankTaxDetails &&
      !showPersonalInfoReview &&
      !showPasswordPrompt &&
      profile &&
      profile.role === 'employee' &&
      (profile as any).has_reviewed_personal_info === true &&
      (profile as any).pan
    ) {
      const personalInfo = profile as any;
      const hasEmergencyContacts = personalInfo?.emergency_contacts &&
        Array.isArray(personalInfo.emergency_contacts) &&
        personalInfo.emergency_contacts.length > 0 &&
        personalInfo.emergency_contacts.some((contact: any) =>
          contact.name && contact.relationship && contact.phone && contact.email
        );

      if (!hasEmergencyContacts && !showEmergencyNominee && !showConsent && !showWelcome) {
        const timer = setTimeout(() => {
          setShowEmergencyNominee(true);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [showBankTaxDetails, showPersonalInfoReview, showPasswordPrompt, profile, showEmergencyNominee, showConsent, showWelcome]);

  // Show consent after emergency/nominee details are completed
  useEffect(() => {
    if (
      !showEmergencyNominee &&
      !showBankTaxDetails &&
      !showPersonalInfoReview &&
      !showPasswordPrompt &&
      profile &&
      profile.role === 'employee'
    ) {
      const personalInfo = profile as any;
      const hasEmergencyContacts = personalInfo?.emergency_contacts &&
        Array.isArray(personalInfo.emergency_contacts) &&
        personalInfo.emergency_contacts.length > 0 &&
        personalInfo.emergency_contacts.some((contact: any) =>
          contact.name && contact.relationship && contact.phone && contact.email
        );

      // Check if all consent fields are completed
      const hasConsent = personalInfo?.policy_acknowledged &&
        personalInfo?.terms_accepted &&
        personalInfo?.data_consent;

      if (hasEmergencyContacts && !hasConsent && !showConsent && !showWelcome) {
        const timer = setTimeout(() => {
          setShowConsent(true);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [showEmergencyNominee, showBankTaxDetails, showPersonalInfoReview, showPasswordPrompt, profile, showConsent, showWelcome]);

  // Show welcome animation when onboarding is complete (after consent is filled)
  useEffect(() => {
    if (
      !showPasswordPrompt &&
      !showPersonalInfoReview &&
      !showBankTaxDetails &&
      !showEmergencyNominee &&
      !showConsent && // Wait for consent form to be dismissed
      profile &&
      profile.role === 'employee' &&
      checkOnboardingComplete() &&
      !showWelcome
    ) {
      // Check if we've already shown welcome (to avoid showing it again)
      const personalInfo = profile as any;
      const hasConsent = personalInfo?.policy_acknowledged &&
        personalInfo?.terms_accepted &&
        personalInfo?.data_consent;
      const hasSeenWelcome = personalInfo?.has_seen_welcome_animation === true;

      // Only show welcome if consent is complete and we haven't shown it yet
      if (hasConsent && !hasSeenWelcome && !welcomeMarkedAsSeen) {
        // Mark as seen immediately to prevent multiple triggers
        setWelcomeMarkedAsSeen(true);

        // Mark in database immediately
        if (session?.token) {
          fetch(`${API_URL}/me/mark-welcome-seen`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${session.token}`,
              'Content-Type': 'application/json',
            },
          }).catch(console.error);
        }

        const timer = setTimeout(() => {
          setShowWelcome(true);
        }, 500);
        return () => clearTimeout(timer);
      }
    }
  }, [showPasswordPrompt, showPersonalInfoReview, showBankTaxDetails, showEmergencyNominee, showConsent, profile, showWelcome, session, API_URL]);

  // Load Unbounded font

  useEffect(() => {
    const initial = initDarkMode();
    setTheme(initial);
    
    // Function to check and update dark mode state
    const checkDarkMode = () => {
      // Check actual dark mode state, not just the theme setting
      const actualDark = isDark();
      setIsDarkMode(actualDark);
    };
    
    // Check immediately
    checkDarkMode();
    
    // Check multiple times to ensure we catch the state after dark mode is applied
    // This handles the async nature of dark mode initialization
    const timeoutIds = [
      setTimeout(checkDarkMode, 50),
      setTimeout(checkDarkMode, 150),
      setTimeout(checkDarkMode, 300),
    ];

    // Listen for dark mode changes if using system preference
    if (initial === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const updateDarkMode = () => {
        // Check actual state, not just media query
        const actualDark = isDark();
        setIsDarkMode(actualDark);
      };
      mediaQuery.addEventListener('change', updateDarkMode);
      return () => {
        timeoutIds.forEach(id => clearTimeout(id));
        mediaQuery.removeEventListener('change', updateDarkMode);
      };
    }
    
    return () => {
      timeoutIds.forEach(id => clearTimeout(id));
    };
  }, []);

  function toggleTheme() {
    // Always check the actual current dark mode state, not the React state
    // This ensures we get the real state even if there's a race condition
    const currentDark = isDark();
    const nextMode: DarkMode = currentDark ? 'light' : 'dark';
    
    setTheme(nextMode);
    setDarkMode(nextMode);
    // Update state immediately based on what we're switching to
    setIsDarkMode(!currentDark);
  }

  // Update isDarkMode when theme changes - check actual state
  useEffect(() => {
    // Use a small delay to ensure dark mode has been applied
    const timeoutId = setTimeout(() => {
      const actualDark = isDark();
      setIsDarkMode(actualDark);
    }, 50);
    
    return () => clearTimeout(timeoutId);
  }, [theme]);

  useEffect(() => {
    const id = 'unbounded-font-link';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href =
        'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;800&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  // Close user menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const menuElement = document.getElementById('user-menu');
      const buttonElement = document.getElementById('user-menu-button');
      if (
        menuElement &&
        buttonElement &&
        !menuElement.contains(target) &&
        !buttonElement.contains(target)
      ) {
        setUserMenuOpen(false);
      }
    };

    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [userMenuOpen]);

  function signOut() {
    clearAuth();
    window.location.href = '/login';
  }

  return (
    <div className="min-h-screen bg-white text-slate-800 relative overflow-x-hidden">
      {/* Fixed Top Bar - Full Width */}
      <header className="fixed top-0 left-0 right-0 z-50 h-16 bg-white border-b border-slate-200">
        <div className="flex h-full items-center justify-between px-4">
          {/* Left: Branding */}
          <div className="flex items-center">
            <div
              className="text-3xl font-extrabold leading-tight whitespace-nowrap"
              style={{
                fontFamily: '"Unbounded", ui-sans-serif, system-ui',
                color: '#82C341',
              }}
            >
              Mojito People
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2">
            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${isDarkMode ? 'light' : 'dark'} mode`}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 text-slate-700 transition-all duration-200 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {isDarkMode ? (
                <Sun className="h-5 w-5 text-amber-500" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </button>

            {/* Notifications */}
            <div className="flex items-center">
              <NotificationBell />
            </div>

            {/* User Menu */}
            <div className="relative">
              <button
                id="user-menu-button"
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
                aria-label="User menu"
                aria-expanded={userMenuOpen}
              >
                <img
                  src={profile?.avatar_url || '/user.png'}
                  alt="avatar"
                  className="h-9 w-9 rounded-full object-cover ring-2 ring-brand-200"
                />
                <div className="hidden min-w-0 md:block">
                  <div className="truncate text-sm font-semibold text-slate-900">
                    {profile?.full_name || profile?.email || '—'}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {profile?.email}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${userMenuOpen ? 'rotate-180' : ''
                    }`}
                />
              </button>

              {/* User Dropdown Menu */}
              {userMenuOpen && (
                <div
                  id="user-menu"
                  className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-white shadow-lg ring-1 ring-slate-200 py-2 z-50"
                >
                  {/* User Info */}
                  <div className="px-4 py-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <img
                        src={profile?.avatar_url || '/user.png'}
                        alt="avatar"
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-brand-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-slate-900">
                          {profile?.full_name || profile?.email || '—'}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-slate-500">
                          {profile?.email}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3">
                      <span className="inline-flex rounded-full bg-brand-50 px-2 py-1 text-[10px] font-semibold text-brand-700 ring-1 ring-brand-100 capitalize">
                        {profile?.role || 'employee'}
                      </span>
                    </div>
                  </div>

                  {/* Menu Items */}
                  <div className="py-1">
                    <button
                      onClick={() => {
                        navigate('/profile');
                        setUserMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      <span>View Profile</span>
                      <ChevronRight className="ml-auto h-4 w-4 text-slate-400" />
                    </button>
                    <button
                      onClick={() => {
                        signOut();
                        setUserMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* App Layout */}
      <div className="flex pt-16">
        {/* Sidebar - Full Height */}
        <aside className={`fixed left-0 top-16 h-[calc(100vh-4rem)] bg-white border-r border-slate-200 transition-all duration-300 ease-in-out flex flex-col ${sidebarCollapsed ? 'w-20 max-md:w-0' : 'w-72'
          }`}>
          <div className={`flex-1 overflow-y-auto p-4 ${sidebarCollapsed ? 'px-2' : ''} pb-16`}>
            {/* Nav */}
            <nav className="space-y-1">
              {/* General Section */}
              <div>
                {role === 'employee' ? (
                  // For employees: no header shown, always expanded
                  null
                ) : (
                  // For non-employees: clickable button with collapse/expand
                  <button
                    onClick={() => {
                      // If General is expanded, collapse it and expand Admin Panel
                      // If Admin Panel is expanded, expand General and collapse Admin Panel
                      setExpandedSection(expandedSection === 'general' ? 'admin' : 'general');
                    }}
                    className={`flex w-full items-center justify-between px-4 py-4 text-left text-slate-700 transition-colors hover:bg-slate-50 ${sidebarCollapsed ? 'justify-center px-2' : ''
                      }`}
                  >
                    {!sidebarCollapsed && (
                      <span className="text-base font-semibold uppercase tracking-wide">Employee</span>
                    )}
                    {expandedSection === 'general' ? (
                      <ChevronUp className={`h-5 w-5 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${sidebarCollapsed ? 'mx-auto' : ''}`} />
                    ) : (
                      <ChevronDown className={`h-5 w-5 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${sidebarCollapsed ? 'mx-auto' : ''}`} />
                    )}
                  </button>
                )}
                <div
                  className="grid overflow-hidden transition-[grid-template-rows] duration-500 ease-in-out"
                  style={{
                    gridTemplateRows: role === 'employee' || expandedSection === 'general' ? '1fr' : '0fr',
                  }}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className={`mt-1 space-y-1 transition-opacity duration-500 ease-in-out ${role === 'employee' || expandedSection === 'general' ? 'opacity-100' : 'opacity-0'} ${sidebarCollapsed ? '' : 'pl-2'}`}>
                      <NavItem to="/" icon={LayoutDashboard} collapsed={sidebarCollapsed}>
                        Dashboard
                      </NavItem>
                      <NavItem to="/time" icon={Clock} collapsed={sidebarCollapsed}>
                        Attendance
                      </NavItem>
                      <NavItem to="/timeflow" icon={Hourglass} collapsed={sidebarCollapsed}>
                        Timeflow
                      </NavItem>
                      <NavItem to="/tasks" icon={ListTodo} collapsed={sidebarCollapsed}>
                        Tasks
                      </NavItem>
                      {role !== 'admin' && (
                        <NavItem to="/leave" icon={TreePalm} collapsed={sidebarCollapsed}>
                          Request Leave
                        </NavItem>
                      )}
                      <NavItem to="/announcements" icon={Citrus} collapsed={sidebarCollapsed}>
                        Lime Board
                      </NavItem>
                      <NavItem to="/expenses" icon={Receipt} collapsed={sidebarCollapsed}>
                        Claim Expense
                      </NavItem>
                      <NavItem to="/aura" icon={Sparkles} collapsed={sidebarCollapsed}>
                        My Aura
                      </NavItem>
                      <NavItem to="/policies" icon={Shield} collapsed={sidebarCollapsed}>
                        Policies
                      </NavItem>
                      <NavItem to="/profile" icon={User} collapsed={sidebarCollapsed}>
                        Profile
                      </NavItem>
                    </div>
                  </div>
                </div>
              </div>

              {/* Admin Section */}
              {isStaff && (
                <div>
                  <button
                    onClick={() => {
                      // If Admin Panel is expanded, collapse it and expand General
                      // If General is expanded, expand Admin Panel and collapse General
                      setExpandedSection(expandedSection === 'admin' ? 'general' : 'admin');
                    }}
                    className={`flex w-full items-center justify-between px-4 py-4 text-left text-slate-700 transition-colors hover:bg-slate-50 ${sidebarCollapsed ? 'justify-center px-2' : ''
                      }`}
                  >
                    {!sidebarCollapsed && (
                      <span className="text-base font-semibold uppercase tracking-wide">
                        {role === 'manager' ? 'Manager Panel' : role === 'hr' ? 'HR Panel' : 'Admin Panel'}
                      </span>
                    )}
                    {expandedSection === 'admin' ? (
                      <ChevronUp className={`h-5 w-5 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${sidebarCollapsed ? 'mx-auto' : ''}`} />
                    ) : (
                      <ChevronDown className={`h-5 w-5 text-slate-500 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${sidebarCollapsed ? 'mx-auto' : ''}`} />
                    )}
                  </button>
                  <div
                    className="grid overflow-hidden transition-[grid-template-rows] duration-500 ease-in-out"
                    style={{
                      gridTemplateRows: expandedSection === 'admin' ? '1fr' : '0fr',
                    }}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className={`mt-1 space-y-1 transition-opacity duration-500 ease-in-out ${expandedSection === 'admin' ? 'opacity-100' : 'opacity-0'} ${sidebarCollapsed ? '' : 'pl-2'}`}>
                        {['admin', 'hr'].includes(role) && (
                          <NavItem to="/checkins" icon={ClipboardCheck} collapsed={sidebarCollapsed}>
                            Check-ins
                          </NavItem>
                        )}
                        {['admin', 'hr', 'manager'].includes(role) && (
                          <NavItem to="/leave-management" icon={CalendarIcon} collapsed={sidebarCollapsed}>
                            Leave Management
                          </NavItem>
                        )}
                        {(['admin', 'hr', 'manager'].includes(role)) && (
                          <NavItem to="/expense-management" icon={CheckCircle2} collapsed={sidebarCollapsed}>
                            Expense Management
                          </NavItem>
                        )}
                        {['admin', 'hr'].includes(role) && (
                          <NavItem to="/people" icon={Users} collapsed={sidebarCollapsed}>
                            People
                          </NavItem>
                        )}
                        {isStaff && (
                          <NavItem to="/hierarchy" icon={Network} collapsed={sidebarCollapsed}>
                            Team Structure
                          </NavItem>
                        )}
                        {role === 'admin' && (
                          <NavItem to="/clients" icon={Building2} collapsed={sidebarCollapsed}>
                            Client Directory
                          </NavItem>
                        )}
                        {['admin', 'hr'].includes(role) && (
                          <NavItem to="/aura-admin" icon={Settings} collapsed={sidebarCollapsed}>
                            Aura Admin
                          </NavItem>
                        )}
                        <NavItem to="/leave-regularization" icon={RotateCcw} collapsed={sidebarCollapsed}>
                          Leave Regularization
                        </NavItem>
                        {role === 'admin' && (
                          <NavItem to="/bug-reports" icon={Bug} collapsed={sidebarCollapsed}>
                            Bug Reports
                          </NavItem>
                        )}
                        {canViewBillables && (
                          <NavItem to="/billables" icon={DollarSign} collapsed={sidebarCollapsed}>
                            Billables
                          </NavItem>
                        )}
                        {canViewBillables && (
                          <NavItem to="/ad-spend" icon={Receipt} collapsed={sidebarCollapsed}>
                            Ad Spend
                          </NavItem>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </nav>
          </div>

          {/* Sidebar Toggle Button - Fixed at Bottom */}
          <div className={`border-t border-slate-200 bg-white py-1.5 ${sidebarCollapsed ? 'px-2' : 'px-4'}`}>
            <button
              onClick={toggleSidebar}
              className={`flex w-full items-center justify-center rounded-lg transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 ${sidebarCollapsed ? 'p-1.5' : 'p-1.5'
                }`}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-5 w-5 text-slate-600" />
              ) : (
                <ChevronLeft className="h-5 w-5 text-slate-600" />
              )}
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className={`flex-1 min-h-[calc(100vh-4rem)] bg-slate-50 transition-all duration-300 ease-in-out ${sidebarCollapsed ? 'ml-20 max-md:ml-0' : 'ml-72'
          }`}>
          <div className="h-full p-6">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Bug Report Button - Floating button visible on all pages */}
      <BugReportButton />
      <GuidebookButton />

      {/* Offline Indicator */}
      <OfflineIndicator />

      {/* Password Change Prompt - Show on first login */}
      {showPasswordPrompt && (
        <PasswordChangePrompt
          onDismiss={() => setShowPasswordPrompt(false)}
        />
      )}

      {/* Personal Info Review Prompt - Show for employees who haven't reviewed */}
      {showPersonalInfoReview && (
        <PersonalInfoReviewPrompt
          onComplete={() => setShowPersonalInfoReview(false)}
        />
      )}

      {/* Bank & Tax Details Prompt - Show for employees with incomplete details */}
      {showBankTaxDetails && (
        <BankTaxDetailsPrompt
          onDismiss={() => setShowBankTaxDetails(false)}
        />
      )}

      {/* Emergency & Nominee Details Prompt */}
      {showEmergencyNominee && (
        <EmergencyNomineeDetailsPrompt
          onDismiss={() => setShowEmergencyNominee(false)}
        />
      )}

      {/* Consent & Acknowledgement Prompt */}
      {showConsent && (
        <ConsentAcknowledgementPrompt
          onDismiss={() => setShowConsent(false)}
        />
      )}

      {/* Welcome Animation */}
      {showWelcome && (
        <WelcomeAnimation
          onComplete={() => {
            setShowWelcome(false);
          }}
        />
      )}
    </div>
  );
}
