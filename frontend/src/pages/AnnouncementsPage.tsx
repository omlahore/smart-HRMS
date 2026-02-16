import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { uploadFile } from '../lib/storage';
import { Plus, Edit2, Trash2, FileText, X, Upload, MessageCircle, Smile } from 'lucide-react';
import { API_URL } from '../lib/api';
import { handleApiError, validateRequired, extractErrorMessage, showToast } from '../lib/errorHandler';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import LoadingButton from '../components/LoadingButton';

const REACTIONS = ['👍', '🎉', '❤️', '👏', '🔥'];

type ReactionSummary = {
  counts: Record<string, number>;
  viewer: string | null;
};

type AnnouncementComment = {
  id: string;
  content: string;
  created_at: string;
  user?: {
    id: string;
    full_name?: string;
    email?: string;
    avatar_url?: string | null;
  };
};

type Announcement = {
  id: string;
  title: string;
  description: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  allow_comments: boolean;
  allow_reactions: boolean;
  reactions?: ReactionSummary;
  comments?: AnnouncementComment[];
  creator?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
};

export default function AnnouncementsPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const isHR = ['admin', 'hr'].includes(profile?.role || '');

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentPath, setAttachmentPath] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [allowReactions, setAllowReactions] = useState(true);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});
  const [commentDeleting, setCommentDeleting] = useState<Record<string, boolean>>({});
  const [reactionBusy, setReactionBusy] = useState<string | null>(null);
  
  // Delete confirmation dialog
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; id: string | null }>({ show: false, id: null });
  const [commentDeleteConfirm, setCommentDeleteConfirm] = useState<{ show: boolean; id: string | null }>({ show: false, id: null });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const url = `${API_URL}/announcements`;
      console.log('Loading announcements from:', url);
      
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });

      console.log('Response status:', res.status, res.statusText);

      if (!res.ok) {
        let errorMessage = 'Failed to load announcements';
        try {
          const json = await res.json();
          errorMessage = json.error || errorMessage;
        } catch (parseErr) {
          const text = await res.text().catch(() => '');
          errorMessage = `Server error (${res.status}): ${text || res.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const json = await res.json();
      setAnnouncements(json);
    } catch (e: any) {
      console.error('Error loading announcements:', e);
      setError(e?.message || 'Failed to load announcements');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function resetForm() {
    setTitle('');
    setDescription('');
    setAttachmentUrl(null);
    setAttachmentPath(null);
    setAttachmentName(null);
    setShowForm(false);
    setEditingId(null);
    setAllowComments(true);
    setAllowReactions(true);
  }

  function startEdit(ann: Announcement & { attachment_path?: string | null }) {
    setTitle(ann.title);
    setDescription(ann.description || '');
    setAttachmentUrl(ann.attachment_url);
    setAttachmentPath(ann.attachment_path || null);
    setAttachmentName(ann.attachment_name);
    setEditingId(ann.id);
    setShowForm(true);
    setAllowComments(Boolean(ann.allow_comments));
    setAllowReactions(Boolean(ann.allow_reactions));
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setAttachmentName(file.name);

    setUploading(true);
    try {
      const path = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
      const { path: storedPath, url } = await uploadFile('announcements', path, file, token);
      setAttachmentPath(storedPath);
      setAttachmentUrl(url);
    } catch (e: any) {
      console.error('Upload error:', e);
      showToast.error('Failed to upload file');
      setAttachmentName(null);
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateRequired(title, 'Title')) {
      return;
    }

    setSaving(true);
    try {
      const body: any = {
        title: title.trim(),
        description: description.trim() || null,
      allow_comments: allowComments,
      allow_reactions: allowReactions,
      };

      if (attachmentPath !== null && attachmentPath !== undefined) {
        body.attachment_url = attachmentPath;
        body.attachment_name = attachmentName;
      } else {
        body.attachment_url = null;
        body.attachment_name = null;
      }

      const url = editingId ? `${API_URL}/announcements/${editingId}` : `${API_URL}/announcements`;
      const method = editingId ? 'PATCH' : 'POST';

      console.log('Saving announcement to:', url);
      
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      console.log('Response status:', res.status, res.statusText);

      if (!res.ok) {
        let errorMessage = 'Failed to save announcement';
        try {
          const json = await res.json();
          errorMessage = json.error || errorMessage;
          console.error('Error response:', json);
        } catch (parseErr) {
          const text = await res.text().catch(() => '');
          errorMessage = `Server error (${res.status}): ${text || res.statusText}`;
          console.error('Failed to parse error response:', text);
        }
        throw new Error(errorMessage);
      }

      resetForm();
      await load();
      showToast.success(editingId ? 'Announcement updated successfully' : 'Announcement created successfully');
    } catch (e: any) {
      console.error('Save error:', e);
      const message = extractErrorMessage(e, 'Failed to save announcement');
      showToast.error(message);
    } finally {
      setSaving(false);
    }
  }

  function openDeleteConfirm(id: string) {
    setDeleteConfirm({ show: true, id });
  }

  function closeDeleteConfirm() {
    setDeleteConfirm({ show: false, id: null });
  }

  async function handleDelete() {
    const id = deleteConfirm.id;
    if (!id) return;

    try {
      const res = await fetch(`${API_URL}/announcements/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        await handleApiError(res, 'Failed to delete announcement');
        return;
      }

      closeDeleteConfirm();
      await load();
      showToast.success('Announcement deleted successfully');
    } catch (e: any) {
      console.error('Delete error:', e);
      // Error already handled by handleApiError
    }
  }

  function removeAttachment() {
    setAttachmentUrl(null);
    setAttachmentPath(null);
    setAttachmentName(null);
  }

  function applyAnnouncementPatch(id: string, patch: Partial<Announcement>) {
    setAnnouncements((prev) =>
      prev.map((ann) => (ann.id === id ? { ...ann, ...patch } : ann))
    );
  }

  async function toggleReaction(announcementId: string, emoji: string) {
    if (!token) return;
    const busyKey = `${announcementId}:${emoji}`;
    setReactionBusy(busyKey);
    try {
      const res = await fetch(`${API_URL}/announcements/${announcementId}/reactions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ emoji }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to update reaction');
      }

      const summary = await res.json();
      applyAnnouncementPatch(announcementId, { reactions: summary });
    } catch (e: any) {
      console.error('Reaction error:', e);
      const message = extractErrorMessage(e, 'Failed to react');
      showToast.error(message);
    } finally {
      setReactionBusy(null);
    }
  }

  async function submitComment(announcementId: string) {
    if (!token) return;
    const content = (commentDrafts[announcementId] || '').trim();
    if (!content) return;

    setCommentSubmitting((prev) => ({ ...prev, [announcementId]: true }));
    try {
      const res = await fetch(`${API_URL}/announcements/${announcementId}/comments`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to add comment');
      }

      const comments = await res.json();
      applyAnnouncementPatch(announcementId, { comments });
      setCommentDrafts((prev) => ({ ...prev, [announcementId]: '' }));
      showToast.success('Comment added successfully');
    } catch (e: any) {
      console.error('Comment error:', e);
      const message = extractErrorMessage(e, 'Failed to add comment');
      showToast.error(message);
    } finally {
      setCommentSubmitting((prev) => ({ ...prev, [announcementId]: false }));
    }
  }

  function openCommentDeleteConfirm(announcementId: string, commentId: string) {
    // Store announcementId for use in removeComment
    setCommentDeleteConfirm({ show: true, id: `${announcementId}:${commentId}` });
  }

  function closeCommentDeleteConfirm() {
    setCommentDeleteConfirm({ show: false, id: null });
  }

  async function removeComment() {
    if (!token || !commentDeleteConfirm.id) return;
    
    const [announcementId, commentId] = commentDeleteConfirm.id.split(':');
    if (!announcementId || !commentId) return;

    setCommentDeleting((prev) => ({ ...prev, [commentId]: true }));
    try {
      const res = await fetch(
        `${API_URL}/announcements/${announcementId}/comments/${commentId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!res.ok) {
        await handleApiError(res, 'Failed to delete comment');
        return;
      }

      const comments = await res.json();
      applyAnnouncementPatch(announcementId, { comments });
      closeCommentDeleteConfirm();
      showToast.success('Comment deleted successfully');
    } catch (e: any) {
      console.error('Delete comment error:', e);
      // Error already handled by handleApiError
    } finally {
      setCommentDeleting((prev) => ({ ...prev, [commentId]: false }));
    }
  }

  const canDeleteComment = (authorId?: string | null) =>
    Boolean(authorId) && (authorId === profile?.id || isHR);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Lime Board</h1>
          <p className="mt-1 text-sm text-slate-600">
            {isHR ? 'Share updates and manage engagement' : 'See what’s new across the team'}
          </p>
        </div>
        {isHR && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Post
          </button>
        )}
      </div>

      {/* Form (HR/Admin only) */}
      {isHR && showForm && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? 'Edit Post' : 'New Post'}
            </h2>
            <button onClick={resetForm} className="text-slate-400 hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="w-full rounded-xl border border-slate-200 px-4 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Attachment (Optional)</label>
              {attachmentUrl ? (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FileText className="h-5 w-5 text-slate-500" />
                    <div>
                      <div className="text-sm font-medium text-slate-900">{attachmentName}</div>
                      <a
                        href={attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-brand-700 hover:underline"
                      >
                        View file
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeAttachment}
                    className="rounded-lg p-1 text-slate-400 hover:text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 transition-colors hover:border-brand-400 hover:bg-brand-50">
                  {uploading ? (
                    <>
                      <LoadingSpinner size="sm" />
                      <span className="text-sm text-slate-600">Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 text-slate-500" />
                      <span className="text-sm text-slate-600">Click to upload file or image</span>
                    </>
                  )}
                  <input type="file" className="hidden" onChange={handleFileChange} disabled={uploading} />
                </label>
              )}
            </div>

            <div className="grid gap-4 rounded-2xl border border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-2">
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={allowReactions}
                  onChange={(e) => setAllowReactions(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <span className="font-semibold">Enable reactions</span>
                  <span className="block text-xs text-slate-500">
                    Allow teammates to react with emojis on this Lime Board post.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={allowComments}
                  onChange={(e) => setAllowComments(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <span className="font-semibold">Enable comments</span>
                  <span className="block text-xs text-slate-500">
                    Let employees respond or ask questions right beneath the announcement.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex gap-3">
              <LoadingButton
                type="submit"
                loading={saving || uploading}
                loadingText={saving ? 'Saving...' : uploading ? 'Uploading...' : undefined}
                variant="primary"
                className="flex-1"
              >
                {editingId ? 'Update' : 'Create'}
              </LoadingButton>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <LoadingSpinner size="md" text="Loading Lime Board posts..." />
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-red-50 p-6 text-sm text-red-700 ring-1 ring-red-200">{error}</div>
      ) : announcements.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="text-center text-slate-500">No Lime Board posts yet.</div>
        </div>
      ) : (
        <div className="space-y-4">
          {announcements.map((ann) => (
            <div key={ann.id} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="mb-2 flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-slate-900">{ann.title}</h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {(() => {
                        const date = new Date(ann.created_at);
                        const day = date.getDate();
                        const monthNames = [
                          'January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'
                        ];
                        const month = monthNames[date.getMonth()];
                        const year = date.getFullYear();
                        return `${day} ${month} ${year}`;
                      })()}
                    </span>
                  </div>
                  {ann.description && (
                    <p className="mb-3 whitespace-pre-wrap text-sm text-slate-700">{ann.description}</p>
                  )}
                  {ann.attachment_url && (
                    <a
                      href={ann.attachment_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
                    >
                      <FileText className="h-4 w-4" />
                      {ann.attachment_name || 'View Attachment'}
                    </a>
                  )}
                  {ann.creator && (
                    <div className="mt-3 text-xs text-slate-500">
                      Posted by {ann.creator.full_name || ann.creator.email}
                    </div>
                  )}
                </div>
                {/* Only show edit/delete buttons for announcements created by the current user */}
                {isHR && ann.created_by === profile?.id && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={() => startEdit(ann)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                      title="Edit"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => openDeleteConfirm(ann.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {ann.allow_reactions && (
                <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Smile className="h-4 w-4 text-brand-500" />
                    Reactions
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {REACTIONS.map((emoji) => {
                      const summary = ann.reactions || { counts: {}, viewer: null };
                      const count = summary.counts?.[emoji] || 0;
                      const isMine = summary.viewer === emoji;
                      const busy = reactionBusy === `${ann.id}:${emoji}`;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => toggleReaction(ann.id, emoji)}
                          disabled={busy}
                          className={`flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition ${
                            isMine
                              ? 'border-brand-500 bg-brand-50 text-brand-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-600'
                          } ${busy ? 'opacity-60' : ''}`}
                        >
                          <span>{emoji}</span>
                          <span className="text-xs font-semibold">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {ann.allow_comments && (
                <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
                  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <MessageCircle className="h-4 w-4 text-brand-500" />
                    Comments
                  </div>
                  <div className="space-y-3">
                    {(ann.comments || []).length === 0 && (
                      <div className="rounded-xl bg-white/70 p-3 text-sm text-slate-500">
                        No comments yet.
                      </div>
                    )}
                    {(ann.comments || []).map((comment) => (
                      <div key={comment.id} className="rounded-xl bg-white p-3 text-sm shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-800">
                              {comment.user?.full_name ||
                                comment.user?.email ||
                                'Team member'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {comment.user?.email}
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(comment.created_at).toLocaleString()}
                          </div>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-slate-700">{comment.content}</p>
                        {canDeleteComment(comment.user?.id) && (
                          <button
                            onClick={() => openCommentDeleteConfirm(ann.id, comment.id)}
                            disabled={commentDeleting[comment.id]}
                            className="mt-2 text-xs font-semibold text-red-500 hover:text-red-600 disabled:opacity-60"
                          >
                            {commentDeleting[comment.id] ? 'Deleting...' : 'Delete'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <input
                      value={commentDrafts[ann.id] || ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [ann.id]: e.target.value }))
                      }
                      placeholder="Add a comment..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    />
                    <button
                      onClick={() => submitComment(ann.id)}
                      disabled={commentSubmitting[ann.id] || !(commentDrafts[ann.id] || '').trim()}
                      className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                    >
                      {commentSubmitting[ann.id] ? 'Posting...' : 'Post'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Delete Announcement Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.show}
        onClose={closeDeleteConfirm}
        onConfirm={handleDelete}
        title="Delete Announcement?"
        message="Are you sure you want to delete this announcement? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
      />

      {/* Delete Comment Confirmation Dialog */}
      <ConfirmDialog
        isOpen={commentDeleteConfirm.show}
        onClose={closeCommentDeleteConfirm}
        onConfirm={removeComment}
        title="Delete Comment?"
        message="Are you sure you want to delete this comment? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
      />
    </div>
  );
}

