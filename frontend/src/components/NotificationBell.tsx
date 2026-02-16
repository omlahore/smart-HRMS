import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import {
  Bell,
  CheckCircle2,
  XCircle,
  CalendarDays,
  ClipboardList,
  Megaphone,
  FileText,
} from 'lucide-react';
import { API_URL } from '../lib/api';

type Notification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  created_at: string;
  metadata?: any;
};

export default function NotificationBell() {
  const { session } = useAuth();
  const token = session?.token || '';
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(
    'Notification' in window ? Notification.permission : 'default'
  );
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ horizontal: 'left' | 'right'; vertical: 'top' | 'bottom' }>({ horizontal: 'left', vertical: 'bottom' });

  const showBrowserNotification = useCallback((newNotificationsCount: number) => {
    if (!('Notification' in window)) {
      return; // Browser doesn't support notifications
    }

    if (notificationPermission === 'granted') {
      // Load the latest notification to show in the browser notification
      fetch(`${API_URL}/notifications?limit=1&unread_only=true`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(res => res.json())
        .then(data => {
          if (data && data.length > 0) {
            const latest = data[0];
            const notification = new Notification(latest.title, {
              body: latest.message,
              icon: '/logo.png',
              badge: '/logo.png',
              tag: latest.id, // Prevent duplicate notifications
              requireInteraction: false,
            });

            notification.onclick = () => {
              window.focus();
              if (latest.link) {
                navigate(latest.link);
              }
              notification.close();
            };
          } else {
            // Fallback notification if we can't get the latest
            const notification = new Notification('New Notification', {
              body: `You have ${newNotificationsCount} new notification${newNotificationsCount > 1 ? 's' : ''}`,
              icon: '/logo.png',
              badge: '/logo.png',
            });

            notification.onclick = () => {
              window.focus();
              setIsOpen(true);
              notification.close();
            };
          }
        })
        .catch(err => console.error('Error showing browser notification:', err));
    }
  }, [navigate, notificationPermission, token]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/notifications?limit=20&unread_only=false`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data || []);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const loadUnreadCount = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const newCount = data.count || 0;

        setUnreadCount(prevCount => {
          const currentPermission = 'Notification' in window ? Notification.permission : 'default';
          if (newCount > prevCount && currentPermission === 'granted') {
            showBrowserNotification(newCount - prevCount);
          }
          return newCount;
        });
      }
    } catch (error) {
      // Silently fail - don't spam console with network errors
      // This can happen if the user is offline or the API is temporarily unavailable
      if (error instanceof TypeError && error.message.includes('NetworkError')) {
        // Network error - likely offline or CORS issue, ignore
        return;
      }
      console.error('Error loading unread count:', error);
    }
  }, [showBrowserNotification, token]);

  async function requestNotificationPermission() {
    if (!('Notification' in window)) {
      alert('This browser does not support desktop notifications');
      return;
    }

    if (Notification.permission === 'default') {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === 'granted') {
        // Show a welcome notification
        new Notification('Notifications Enabled', {
          body: 'You will now receive desktop notifications for new updates.',
          icon: '/logo.png',
        });
      } else if (permission === 'denied') {
        alert('Notification permission denied. Please enable it in your browser settings to receive desktop notifications.');
      }
    } else {
      setNotificationPermission(Notification.permission);
    }
  }

  async function markAsRead(id: string, link: string | null) {
    if (!token) return;
    try {
      await fetch(`${API_URL}/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });

      // Update local state
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));

      // Navigate if link exists
      if (link) {
        navigate(link);
        setIsOpen(false);
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }

  async function markAllAsRead() {
    if (!token) return;
    try {
      await fetch(`${API_URL}/notifications/read-all`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });

      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Error marking all as read:', error);
    }
  }

  async function clearReadNotifications() {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/notifications/clear-read`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        // Remove read notifications from local state
        setNotifications(prev => prev.filter(n => !n.read));
      }
    } catch (error) {
      console.error('Error clearing read notifications:', error);
    }
  }

  useEffect(() => {
    // Check notification permission status
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);

      // Request permission if not set (but don't be annoying)
      if (Notification.permission === 'default') {
        // Only auto-request after user has interacted with the page
        // We'll show a button instead
      }
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadNotifications();
      loadUnreadCount();

      // Poll for updates every 30 seconds
      const interval = setInterval(() => {
        loadUnreadCount();
        if (isOpen) {
          loadNotifications();
        }
      }, 30000);

      return () => clearInterval(interval);
    }
  }, [token, isOpen, loadNotifications, loadUnreadCount]);

  // Calculate dropdown position to stay within viewport
  const calculatePosition = useCallback(() => {
    if (!isOpen || !buttonRef.current) return;

    const buttonRect = buttonRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const dropdownWidth = 320; // w-80 = 320px
    const dropdownHeight = 500; // max-h-[500px]

    // Check horizontal positioning
    const spaceOnRight = viewportWidth - buttonRect.right;
    const spaceOnLeft = buttonRect.left;
    let horizontal: 'left' | 'right' = 'left';

    // Position to right if there's more space there, or if left would overflow
    if (spaceOnRight < dropdownWidth && spaceOnLeft >= dropdownWidth) {
      horizontal = 'right';
    } else if (spaceOnRight >= dropdownWidth) {
      horizontal = 'left';
    } else {
      // If both sides are tight, use whichever has more space
      horizontal = spaceOnRight > spaceOnLeft ? 'left' : 'right';
    }

    // Check vertical positioning
    const spaceBelow = viewportHeight - buttonRect.bottom;
    const spaceAbove = buttonRect.top;
    let vertical: 'top' | 'bottom' = 'bottom';

    // Position above if there's more space there, or if below would overflow
    if (spaceBelow < dropdownHeight && spaceAbove >= dropdownHeight) {
      vertical = 'top';
    } else if (spaceBelow >= dropdownHeight) {
      vertical = 'bottom';
    } else {
      // If both are tight, use whichever has more space
      vertical = spaceBelow > spaceAbove ? 'bottom' : 'top';
    }

    setDropdownPosition({ horizontal, vertical });
  }, [isOpen]);

  useEffect(() => {
    calculatePosition();

    // Recalculate on window resize
    if (isOpen) {
      window.addEventListener('resize', calculatePosition);
      window.addEventListener('scroll', calculatePosition, true);
      return () => {
        window.removeEventListener('resize', calculatePosition);
        window.removeEventListener('scroll', calculatePosition, true);
      };
    }
  }, [isOpen, calculatePosition]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  function formatTimeAgo(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }

  function getNotificationIcon(type: string) {
    const base = 'h-4 w-4';
    switch (type) {
      case 'leave_approved':
      case 'profile_change_approved':
        return <CheckCircle2 className={`${base} text-emerald-500`} />;
      case 'leave_rejected':
      case 'profile_change_rejected':
        return <XCircle className={`${base} text-red-500`} />;
      case 'leave_requested':
        return <CalendarDays className={`${base} text-sky-500`} />;
      case 'task_assigned':
      case 'task_completed':
      case 'task_collaborator_added':
        return <ClipboardList className={`${base} text-indigo-500`} />;
      case 'task_comment':
        return <ClipboardList className={`${base} text-brand-500`} />;
      case 'announcement':
        return <Megaphone className={`${base} text-amber-500`} />;
      case 'profile_change_request':
        return <FileText className={`${base} text-violet-500`} />;
      default:
        return <Bell className={`${base} text-slate-400`} />;
    }
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={buttonRef}
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) loadNotifications();
        }}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 text-slate-700 transition-all duration-200 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white ring-2 ring-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className={`absolute ${dropdownPosition.horizontal === 'left' ? 'left-0' : 'right-0'} ${dropdownPosition.vertical === 'bottom' ? 'top-12' : 'bottom-12'} z-50 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-lg ring-1 ring-slate-100`}
          style={{
            maxWidth: `min(320px, calc(100vw - 2rem))`,
          }}
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
            <div className="flex items-center gap-2">
              {notificationPermission !== 'granted' && 'Notification' in window && (
                <button
                  onClick={requestNotificationPermission}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                  title="Enable desktop notifications"
                >
                  <Bell className="h-3.5 w-3.5" />
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="text-xs text-brand-600 hover:text-brand-700"
                >
                  Mark all read
                </button>
              )}
              {notifications.some(n => n.read) && (
                <button
                  onClick={clearReadNotifications}
                  className="text-xs text-slate-500 hover:text-slate-700"
                  title="Clear read notifications"
                >
                  Clear read
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[500px] overflow-y-auto">
            {loading ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No notifications yet
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((notification) => (
                  <button
                    key={notification.id}
                    onClick={() => markAsRead(notification.id, notification.link)}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${!notification.read ? 'bg-blue-50/50' : ''
                      }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-sm font-medium ${!notification.read ? 'text-slate-900' : 'text-slate-600'}`}>
                            {notification.title}
                          </p>
                          {!notification.read && (
                            <span className="h-2 w-2 flex-shrink-0 rounded-full bg-brand-600 mt-1.5" />
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {formatTimeAgo(notification.created_at)}
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {notifications.length >= 10 && (
            <div className="border-t border-slate-200 px-4 py-2">
              <button
                onClick={() => {
                  setIsOpen(false);
                  // Load more notifications or show a message
                  loadNotifications();
                }}
                className="w-full text-center text-xs text-brand-600 hover:text-brand-700"
              >
                Load more notifications
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

