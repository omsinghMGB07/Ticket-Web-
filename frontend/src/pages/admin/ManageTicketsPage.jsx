import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import {
  fetchAdminTickets,
  fetchAdminUsers,
  updateAdminTicket,
  updateAdminTicketPriority,
  updateAdminTicketStatus
} from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axiosClient';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/common/FeedbackStates';
import Pagination from '../../components/common/Pagination';
import { PriorityBadge, StatusBadge } from '../../components/common/StatusBadge';
import TicketFilters from '../../components/tickets/TicketFilters';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '../../utils/formatters';

export default function ManageTicketsPage() {
  const [tickets, setTickets] = useState([]);
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [savingId, setSavingId] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status) params.status = status;
      if (priority) params.priority = priority;

      const [ticketData, userData] = await Promise.all([
        fetchAdminTickets(params),
        fetchAdminUsers()
      ]);
      setTickets(ticketData.tickets || []);
      setPagination(ticketData.pagination || null);
      setUsers(userData || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load ticket management queue.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, priority]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleTicketChange(ticketId, field, value) {
    setSavingId(ticketId);
    setError('');
    setActionMessage('');
    try {
      let updated;
      if (field === 'status') {
        updated = await updateAdminTicketStatus(ticketId, value);
      } else if (field === 'priority') {
        updated = await updateAdminTicketPriority(ticketId, value);
      } else {
        updated = await updateAdminTicket(ticketId, { assignedTo: value || null });
      }
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? updated : t)));
      setActionMessage(`Updated "${updated.subject}".`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update ticket.'));
    } finally {
      setSavingId('');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Manage Tickets</h1>
          <p className="page-subtitle">Update ticket status, priority, and assignee directly from the triage queue.</p>
        </div>
      </div>

      {actionMessage && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{actionMessage}</span>
        </div>
      )}

      <div className="card">
        <TicketFilters
          search={search}
          status={status}
          priority={priority}
          onSearchChange={setSearch}
          onStatusChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          onPriorityChange={(value) => {
            setPriority(value);
            setPage(1);
          }}
          onReset={() => {
            setSearch('');
            setDebouncedSearch('');
            setStatus('');
            setPriority('');
            setPage(1);
          }}
        />

        {loading ? (
          <LoadingState message="Loading management queue..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadData} />
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No tickets to manage"
            description="No tickets matched your current search or filter criteria."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Requester</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Assignee</th>
                    <th style={{ textAlign: 'right' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((ticket) => {
                    const isSaving = savingId === ticket._id;
                    return (
                      <tr key={ticket._id}>
                        <td>
                          <Link to={`/admin/tickets/${ticket._id}`} className="ticket-subject-link">
                            {ticket.subject}
                          </Link>
                          <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                            <StatusBadge status={ticket.status} />
                            <PriorityBadge priority={ticket.priority} />
                          </div>
                        </td>
                        <td>
                          <div>{ticket.createdBy?.name || 'Unknown'}</div>
                          <div className="muted-subtext">{ticket.createdBy?.email || ''}</div>
                        </td>
                        <td>
                          <select
                            className="select"
                            style={{ minWidth: 135 }}
                            value={ticket.status}
                            disabled={isSaving}
                            onChange={(e) => handleTicketChange(ticket._id, 'status', e.target.value)}
                            aria-label={`Status for ${ticket.subject}`}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            className="select"
                            style={{ minWidth: 120 }}
                            value={ticket.priority}
                            disabled={isSaving}
                            onChange={(e) => handleTicketChange(ticket._id, 'priority', e.target.value)}
                            aria-label={`Priority for ${ticket.subject}`}
                          >
                            {PRIORITY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select
                            className="select"
                            style={{ minWidth: 160 }}
                            value={ticket.assignedTo?._id || ''}
                            disabled={isSaving}
                            onChange={(e) => handleTicketChange(ticket._id, 'assignedTo', e.target.value)}
                            aria-label={`Assignee for ${ticket.subject}`}
                          >
                            <option value="">Unassigned</option>
                            {users.map((u) => (
                              <option key={u._id} value={u._id}>
                                {u.name} ({u.role})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <Link to={`/admin/tickets/${ticket._id}`} className="btn btn-secondary btn-sm">
                            Open
                          </Link>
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
    </div>
  );
}
