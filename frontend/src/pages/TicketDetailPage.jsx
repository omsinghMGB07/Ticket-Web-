import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit3, Save, Trash2, X } from 'lucide-react';
import { getApiErrorMessage } from '../api/axiosClient';
import {
  deleteTicket,
  fetchTicketActivity,
  fetchTicketById,
  updateTicket
} from '../api/ticketApi';
import { ErrorAlert, LoadingState } from '../components/common/FeedbackStates';
import { PriorityBadge, StatusBadge } from '../components/common/StatusBadge';
import ActivityTimeline from '../components/tickets/ActivityTimeline';
import CommentSection from '../components/tickets/CommentSection';
import { CATEGORY_OPTIONS, formatDateTime, formatLabel } from '../utils/formatters';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [ticket, setTicket] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadTicketDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ticketData, activityData] = await Promise.all([
        fetchTicketById(id),
        fetchTicketActivity(id)
      ]);
      setTicket(ticketData);
      setActivities(activityData || []);
      setSubject(ticketData.subject);
      setCategory(ticketData.category || 'general');
      setDescription(ticketData.description);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load ticket details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTicketDetails();
  }, [loadTicketDetails]);

  const refreshActivities = useCallback(async () => {
    try {
      const activityData = await fetchTicketActivity(id);
      setActivities(activityData || []);
    } catch {
      // Non-critical background refresh
    }
  }, [id]);

  async function handleSaveEdit(event) {
    event.preventDefault();
    setActionError('');

    const trimmedSubject = subject.trim();
    const trimmedDescription = description.trim();
    if (trimmedSubject.length < 3) {
      setActionError('Subject must be at least 3 characters.');
      return;
    }
    if (trimmedDescription.length < 5) {
      setActionError('Description must be at least 5 characters.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateTicket(id, {
        subject: trimmedSubject,
        category,
        description: trimmedDescription
      });
      setTicket(updated);
      setEditing(false);
      await refreshActivities();
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Unable to update ticket.'));
    } finally {
      setSaving(false);
    }
  }

  function handleCancelEdit() {
    setSubject(ticket.subject);
    setCategory(ticket.category || 'general');
    setDescription(ticket.description);
    setActionError('');
    setEditing(false);
  }

  async function handleDelete() {
    if (!window.confirm('Are you sure you want to delete this open ticket?')) return;
    setActionError('');
    setDeleting(true);
    try {
      await deleteTicket(id);
      navigate('/tickets', { replace: true });
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Unable to delete ticket.'));
      setDeleting(false);
    }
  }

  if (loading) return <LoadingState message="Loading ticket details..." />;
  if (error) return <ErrorAlert message={error} onRetry={loadTicketDetails} />;
  if (!ticket) return null;

  const canEdit = ticket.status === 'open' || ticket.status === 'in_progress';
  const canDelete = ticket.status === 'open';

  return (
    <div>
      <div className="page-header">
        <div>
          <Link to="/tickets" className="btn btn-secondary btn-sm" style={{ marginBottom: 12 }}>
            <ArrowLeft size={14} />
            <span>Back to My Tickets</span>
          </Link>
          <h1 className="page-title">{ticket.subject}</h1>
          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <span className="muted-subtext">Category: {formatLabel(ticket.category)}</span>
            <span className="muted-subtext">Created {formatDateTime(ticket.createdAt)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {canEdit && !editing && (
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Edit3 size={15} />
              <span>Edit Ticket</span>
            </button>
          )}
          {canDelete && (
            <button type="button" className="btn btn-danger" disabled={deleting} onClick={handleDelete}>
              <Trash2 size={15} />
              <span>{deleting ? 'Deleting...' : 'Delete'}</span>
            </button>
          )}
        </div>
      </div>

      <ErrorAlert message={actionError} />

      <div className="two-col-grid">
        <div className="form-stack">
          <div className="card">
            {editing ? (
              <form onSubmit={handleSaveEdit} className="form-stack">
                <div className="card-header">
                  <h2 className="card-title">Edit Ticket</h2>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCancelEdit}>
                    <X size={14} />
                    <span>Cancel</span>
                  </button>
                </div>

                <div className="form-field">
                  <label htmlFor="edit-subject" className="form-label">Subject</label>
                  <input
                    id="edit-subject"
                    type="text"
                    className="input"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    minLength={3}
                    maxLength={160}
                    required
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="edit-category" className="form-label">Category</label>
                  <select
                    id="edit-category"
                    className="select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {CATEGORY_OPTIONS.map((item) => (
                      <option key={item} value={item}>{formatLabel(item)}</option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="edit-description" className="form-label">Description</label>
                  <textarea
                    id="edit-description"
                    className="textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    minLength={5}
                    maxLength={10000}
                    required
                  />
                </div>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    <Save size={15} />
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="card-header">
                  <h2 className="card-title">Description</h2>
                </div>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>
                  {ticket.description}
                </p>
              </>
            )}
          </div>

          <CommentSection ticketId={id} onCommentAdded={refreshActivities} />
        </div>

        <aside className="form-stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Ticket Metadata</h2>
            </div>
            <dl style={{ margin: 0, display: 'grid', gap: 10, fontSize: '0.9rem' }}>
              <div>
                <dt className="muted-subtext">Assigned To</dt>
                <dd style={{ margin: '2px 0 0', fontWeight: 500 }}>
                  {ticket.assignedTo?.name || 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="muted-subtext">Last Updated</dt>
                <dd style={{ margin: '2px 0 0' }}>{formatDateTime(ticket.updatedAt)}</dd>
              </div>
              {ticket.resolvedAt && (
                <div>
                  <dt className="muted-subtext">Resolved At</dt>
                  <dd style={{ margin: '2px 0 0' }}>{formatDateTime(ticket.resolvedAt)}</dd>
                </div>
              )}
            </dl>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Activity History</h2>
            </div>
            <ActivityTimeline activities={activities} />
          </div>
        </aside>
      </div>
    </div>
  );
}
