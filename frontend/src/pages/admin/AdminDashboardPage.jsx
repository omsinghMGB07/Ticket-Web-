import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  X
} from 'lucide-react';
import {
  fetchAdminActivityLogs,
  fetchAdminStats,
  fetchAdminTickets,
  updateAdminTicketPriority,
  updateAdminTicketStatus
} from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axiosClient';
import { fetchTicketActivity } from '../../api/ticketApi';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/common/FeedbackStates';
import Pagination from '../../components/common/Pagination';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import StatsGrid from '../../components/dashboard/StatsGrid';
import ActivityTimeline from '../../components/tickets/ActivityTimeline';
import CommentSection from '../../components/tickets/CommentSection';
import TicketFilters from '../../components/tickets/TicketFilters';
import {
  formatDateTime,
  formatLabel,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS
} from '../../utils/formatters';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');

  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketsError, setTicketsError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);

  const [savingId, setSavingId] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const [selectedTicket, setSelectedTicket] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('comments');
  const [ticketActivities, setTicketActivities] = useState([]);
  const [ticketActivityLoading, setTicketActivityLoading] = useState(false);

  const [recentActivities, setRecentActivities] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadStatsAndFeed = useCallback(async () => {
    setStatsLoading(true);
    setActivityLoading(true);
    setStatsError('');
    try {
      const [statsData, activityData] = await Promise.all([
        fetchAdminStats(),
        fetchAdminActivityLogs({ page: 1, limit: 6 })
      ]);
      setStats(statsData);
      setRecentActivities(activityData.activities || []);
    } catch (err) {
      setStatsError(getApiErrorMessage(err, 'Unable to load dashboard statistics.'));
    } finally {
      setStatsLoading(false);
      setActivityLoading(false);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError('');
    try {
      const params = { page, limit: 8 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;
      if (priorityFilter) params.priority = priorityFilter;

      const data = await fetchAdminTickets(params);
      setTickets(data.tickets || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setTicketsError(getApiErrorMessage(err, 'Unable to load tickets.'));
    } finally {
      setTicketsLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, priorityFilter]);

  useEffect(() => {
    loadStatsAndFeed();
  }, [loadStatsAndFeed]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const loadTicketActivityHistory = useCallback(async (ticketId) => {
    setTicketActivityLoading(true);
    try {
      const data = await fetchTicketActivity(ticketId);
      setTicketActivities(data || []);
    } catch {
      setTicketActivities([]);
    } finally {
      setTicketActivityLoading(false);
    }
  }, []);

  function handleInspectTicket(ticket, tab = 'comments') {
    setSelectedTicket(ticket);
    setInspectorTab(tab);
    loadTicketActivityHistory(ticket._id);
  }

  async function handleStatusChange(ticketId, nextStatus) {
    setSavingId(ticketId);
    setActionError('');
    setFeedbackMessage('');
    try {
      const updated = await updateAdminTicketStatus(ticketId, nextStatus);
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? updated : t)));
      if (selectedTicket?._id === ticketId) {
        setSelectedTicket(updated);
        loadTicketActivityHistory(ticketId);
      }
      setFeedbackMessage(`Status updated to ${formatLabel(nextStatus)} for "${updated.subject}".`);
      loadStatsAndFeed();
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to update ticket status.'));
    } finally {
      setSavingId('');
    }
  }

  async function handlePriorityChange(ticketId, nextPriority) {
    setSavingId(ticketId);
    setActionError('');
    setFeedbackMessage('');
    try {
      const updated = await updateAdminTicketPriority(ticketId, nextPriority);
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? updated : t)));
      if (selectedTicket?._id === ticketId) {
        setSelectedTicket(updated);
        loadTicketActivityHistory(ticketId);
      }
      setFeedbackMessage(`Priority updated to ${formatLabel(nextPriority)} for "${updated.subject}".`);
      loadStatsAndFeed();
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to update ticket priority.'));
    } finally {
      setSavingId('');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Dashboard</h1>
          <p className="page-subtitle">
            Real-time ticket analytics, status and priority management, comments, and event history.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            loadStatsAndFeed();
            loadTickets();
          }}
        >
          <RefreshCw size={15} />
          <span>Refresh Data</span>
        </button>
      </div>

      {statsLoading ? (
        <LoadingState message="Loading ticket statistics..." />
      ) : statsError ? (
        <ErrorAlert message={statsError} onRetry={loadStatsAndFeed} />
      ) : (
        <StatsGrid stats={stats} />
      )}

      {feedbackMessage && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{feedbackMessage}</span>
        </div>
      )}
      <ErrorAlert message={actionError} />

      <div className={selectedTicket ? 'two-col-grid' : undefined}>
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">All Support Tickets</h2>
            <Link to="/admin/manage" className="btn btn-secondary btn-sm">
              Full Triage View
            </Link>
          </div>

          <TicketFilters
            search={search}
            status={statusFilter}
            priority={priorityFilter}
            onSearchChange={setSearch}
            onStatusChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            onPriorityChange={(value) => {
              setPriorityFilter(value);
              setPage(1);
            }}
            onReset={() => {
              setSearch('');
              setDebouncedSearch('');
              setStatusFilter('');
              setPriorityFilter('');
              setPage(1);
            }}
          />

          {ticketsLoading ? (
            <LoadingState message="Loading tickets..." />
          ) : ticketsError ? (
            <ErrorAlert message={ticketsError} onRetry={loadTickets} />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No tickets found"
              description="Try clearing or adjusting your title search, status, or priority filters."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Ticket Title</th>
                      <th>Requester</th>
                      <th>Status</th>
                      <th>Priority</th>
                      <th style={{ textAlign: 'right' }}>Comments & History</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => {
                      const isSaving = savingId === ticket._id;
                      const isSelected = selectedTicket?._id === ticket._id;
                      return (
                        <tr key={ticket._id} className={isSelected ? 'selected-row' : undefined}>
                          <td>
                            <Link to={`/admin/tickets/${ticket._id}`} className="ticket-subject-link">
                              {ticket.subject}
                            </Link>
                            <div className="muted-subtext">
                              {formatLabel(ticket.category)} · {formatDateTime(ticket.updatedAt)}
                            </div>
                          </td>
                          <td>
                            <div>{ticket.createdBy?.name || 'Unknown'}</div>
                            <div className="muted-subtext">{ticket.createdBy?.email || ''}</div>
                          </td>
                          <td>
                            <select
                              className="select"
                              style={{ minWidth: 132 }}
                              value={ticket.status}
                              disabled={isSaving}
                              onChange={(e) => handleStatusChange(ticket._id, e.target.value)}
                              aria-label={`Update status for ${ticket.subject}`}
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              className="select"
                              style={{ minWidth: 118 }}
                              value={ticket.priority}
                              disabled={isSaving}
                              onChange={(e) => handlePriorityChange(ticket._id, e.target.value)}
                              aria-label={`Update priority for ${ticket.subject}`}
                            >
                              {PRIORITY_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleInspectTicket(ticket, 'comments')}
                                title="View comments"
                              >
                                <MessageSquare size={14} />
                                <span>Comments</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleInspectTicket(ticket, 'activity')}
                                title="View activity history"
                              >
                                <Activity size={14} />
                                <span>History</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination pagination={pagination} onPageChange={setPage} />
            </>
          )}
        </div>

        {selectedTicket && (
          <aside className="form-stack">
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{selectedTicket.subject}</h2>
                  <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                    <StatusBadge status={selectedTicket.status} />
                    <PriorityBadge priority={selectedTicket.priority} />
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedTicket(null)}
                  aria-label="Close ticket inspector"
                >
                  <X size={14} />
                </button>
              </div>

              <p className="muted-subtext" style={{ marginTop: 0 }}>
                {selectedTicket.description}
              </p>

              <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${inspectorTab === 'comments' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setInspectorTab('comments')}
                >
                  <MessageSquare size={14} />
                  <span>Comments</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${inspectorTab === 'activity' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setInspectorTab('activity')}
                >
                  <Activity size={14} />
                  <span>Activity History</span>
                </button>
                <Link
                  to={`/admin/tickets/${selectedTicket._id}`}
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLink size={14} />
                  <span>Full Page</span>
                </Link>
              </div>

              {inspectorTab === 'comments' ? (
                <CommentSection
                  key={selectedTicket._id}
                  ticketId={selectedTicket._id}
                  onCommentAdded={() => {
                    loadTicketActivityHistory(selectedTicket._id);
                    loadStatsAndFeed();
                  }}
                />
              ) : ticketActivityLoading ? (
                <LoadingState message="Loading activity history..." />
              ) : (
                <ActivityTimeline activities={ticketActivities} />
              )}
            </div>
          </aside>
        )}
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <h2 className="card-title">Recent System Activity History</h2>
          <Link to="/admin/activity" className="btn btn-secondary btn-sm">
            View All Activity Logs
          </Link>
        </div>
        {activityLoading ? (
          <LoadingState message="Loading recent activity..." />
        ) : (
          <ActivityTimeline activities={recentActivities} />
        )}
      </div>
    </div>
  );
}
