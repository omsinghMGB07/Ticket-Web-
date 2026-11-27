import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, RotateCcw } from 'lucide-react';
import { fetchAdminActivityLogs } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axiosClient';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/common/FeedbackStates';
import Pagination from '../../components/common/Pagination';
import { EVENT_OPTIONS, formatDateTime, formatLabel } from '../../utils/formatters';

export default function ActivityLogsPage() {
  const [activities, setActivities] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 15 };
      if (action) params.action = action;

      const data = await fetchAdminActivityLogs(params);
      setActivities(data.activities || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load activity logs.'));
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity Logs</h1>
          <p className="page-subtitle">Real-time event audit trail generated across ticket workflows.</p>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ maxWidth: 260 }}
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by event type"
          >
            <option value="">All Event Types</option>
            {EVENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          {action && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setAction('');
                setPage(1);
              }}
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {loading ? (
          <LoadingState message="Loading activity logs..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadLogs} />
        ) : activities.length === 0 ? (
          <EmptyState
            title="No activity logs found"
            description="Events will appear here as users and admins create, update, comment on, and resolve tickets."
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Description</th>
                    <th>Ticket</th>
                    <th>Actor</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {activities.map((item) => (
                    <tr key={item._id}>
                      <td>
                        <span className="badge badge-role">
                          <Activity size={12} />
                          <span>{formatLabel(item.action.toLowerCase())}</span>
                        </span>
                      </td>
                      <td>{item.description || '—'}</td>
                      <td>
                        {item.ticket?._id ? (
                          <Link
                            to={`/admin/tickets/${item.ticket._id}`}
                            className="ticket-subject-link"
                          >
                            {item.ticket.subject}
                          </Link>
                        ) : (
                          <span className="muted-subtext">Deleted ticket</span>
                        )}
                      </td>
                      <td>
                        <div>{item.actor?.name || 'System'}</div>
                        <div className="muted-subtext">{item.actor?.role || ''}</div>
                      </td>
                      <td className="muted-subtext">{formatDateTime(item.createdAt)}</td>
                    </tr>
                  ))}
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
