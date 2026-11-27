import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';
import {
  fetchAdminTicketById,
  fetchAdminUsers,
  updateAdminTicket
} from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axiosClient';
import { fetchTicketActivity } from '../../api/ticketApi';
import { ErrorAlert, LoadingState } from '../../components/common/FeedbackStates';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import ActivityTimeline from '../../components/tickets/ActivityTimeline';
import CommentSection from '../../components/tickets/CommentSection';
import {
  formatDateTime,
  formatLabel,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS
} from '../../utils/formatters';

export default function AdminTicketDetailPage() {
  const { id } = useParams();

  const [ticket, setTicket] = useState(null);
  const [activities, setActivities] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [status, setStatus] = useState('open');
  const [priority, setPriority] = useState('medium');
  const [assignedTo, setAssignedTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  const loadTicketDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ticketData, activityData, userData] = await Promise.all([
        fetchAdminTicketById(id),
        fetchTicketActivity(id),
        fetchAdminUsers()
      ]);
      setTicket(ticketData);
      setActivities(activityData || []);
      setUsers(userData || []);
      setStatus(ticketData.status);
      setPriority(ticketData.priority);
      setAssignedTo(ticketData.assignedTo?._id || '');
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

  async function handleAdminUpdate(event) {
    event.preventDefault();
    setSaving(true);
    setSaveError('');
    setSaveSuccess('');
    try {
      const updated = await updateAdminTicket(id, {
        status,
        priority,
        assignedTo: assignedTo || null
      });
      setTicket(updated);
      setSaveSuccess('Ticket settings updated.');
      await refreshActivities();
    } catch (err) {
      setSaveError(getApiErrorMessage(err, 'Failed to update ticket.'));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading ticket details..." />;
  if (error) return <ErrorAlert message={error} onRetry={loadTicketDetails} />;
  if (!ticket) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link to="/admin/tickets" className="btn btn-secondary btn-sm" style={{ marginBottom: 12 }}>
            <ArrowLeft size={14} />
            <span>Back to All Tickets</span>
          </Link>
          <h1 className="page-title">{ticket.subject}</h1>
          <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            <span className="muted-subtext">Category: {formatLabel(ticket.category)}</span>
            <span className="muted-subtext">
              Submitted by <strong>{ticket.createdBy?.name || 'User'}</strong> ({ticket.createdBy?.email})
            </span>
          </div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="form-stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Ticket Description</h2>
              <span className="muted-subtext">Created {formatDateTime(ticket.createdAt)}</span>
            </div>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text-secondary)' }}>
              {ticket.description}
            </p>
          </div>

          <CommentSection ticketId={id} onCommentAdded={refreshActivities} />
        </div>

        <aside className="form-stack">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Manage Ticket</h2>
            </div>

            {saveError && <ErrorAlert message={saveError} />}
            {saveSuccess && (
              <div className="alert alert-success" role="status">
                <CheckCircle2 size={17} />
                <span>{saveSuccess}</span>
              </div>
            )}

            <form onSubmit={handleAdminUpdate} className="form-stack">
              <div className="form-field">
                <label htmlFor="admin-status" className="form-label">Status</label>
                <select
                  id="admin-status"
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="admin-priority" className="form-label">Priority</label>
                <select
                  id="admin-priority"
                  className="select"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="admin-assignee" className="form-label">Assigned To</label>
                <select
                  id="admin-assignee"
                  className="select"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id}>
                      {u.name} ({u.role})
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} />
                <span>{saving ? 'Updating...' : 'Save Ticket Changes'}</span>
              </button>
            </form>

            {ticket.resolvedAt && (
              <p className="muted-subtext" style={{ marginTop: 12, marginBottom: 0 }}>
                Resolved on {formatDateTime(ticket.resolvedAt)}
              </p>
            )}
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Activity Logs</h2>
            </div>
            <ActivityTimeline activities={activities} />
          </div>
        </aside>
      </div>
    </div>
  );
}
