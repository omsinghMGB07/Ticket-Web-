import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { getApiErrorMessage } from '../api/axiosClient';
import { fetchTickets, fetchUserStats } from '../api/ticketApi';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/FeedbackStates';
import StatsGrid from '../components/dashboard/StatsGrid';
import TicketTable from '../components/tickets/TicketTable';
import { useAuth } from '../context/AuthContext';

export default function UserDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentTickets, setRecentTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsData, ticketData] = await Promise.all([
        fetchUserStats(),
        fetchTickets({ page: 1, limit: 5 })
      ]);
      setStats(statsData);
      setRecentTickets(ticketData.tickets || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Welcome back, {user?.name}</h1>
          <p className="page-subtitle">Overview of your support tickets and recent updates.</p>
        </div>
        <Link to="/tickets/new" className="btn btn-primary">
          <PlusCircle size={16} />
          <span>New Ticket</span>
        </Link>
      </div>

      {loading ? (
        <LoadingState message="Loading your dashboard..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadDashboard} />
      ) : (
        <>
          <StatsGrid stats={stats} />

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Recent Tickets</h2>
              <Link to="/tickets" className="btn btn-secondary btn-sm">
                View all
              </Link>
            </div>

            {recentTickets.length === 0 ? (
              <EmptyState
                title="No tickets submitted yet"
                description="Create your first support ticket whenever you need assistance."
                action={(
                  <Link to="/tickets/new" className="btn btn-primary btn-sm">
                    Create Ticket
                  </Link>
                )}
              />
            ) : (
              <TicketTable tickets={recentTickets} basePath="/tickets" />
            )}
          </div>
        </>
      )}
    </div>
  );
}
