import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';
import { getApiErrorMessage } from '../api/axiosClient';
import { fetchTickets } from '../api/ticketApi';
import { EmptyState, ErrorAlert, LoadingState } from '../components/common/FeedbackStates';
import Pagination from '../components/common/Pagination';
import TicketFilters from '../components/tickets/TicketFilters';
import TicketTable from '../components/tickets/TicketTable';

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (debouncedSearch) params.search = debouncedSearch;
      if (status) params.status = status;
      if (priority) params.priority = priority;

      const data = await fetchTickets(params);
      setTickets(data.tickets || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load your tickets.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, priority]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  function handleResetFilters() {
    setSearch('');
    setDebouncedSearch('');
    setStatus('');
    setPriority('');
    setPage(1);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">My Tickets</h1>
          <p className="page-subtitle">Search, filter, and track every support request you have submitted.</p>
        </div>
        <Link to="/tickets/new" className="btn btn-primary">
          <PlusCircle size={16} />
          <span>Create Ticket</span>
        </Link>
      </div>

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
          onReset={handleResetFilters}
        />

        {loading ? (
          <LoadingState message="Fetching tickets..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadTickets} />
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No matching tickets found"
            description="Try adjusting your search or filters, or submit a new ticket."
            action={(
              <Link to="/tickets/new" className="btn btn-primary btn-sm">
                Create Ticket
              </Link>
            )}
          />
        ) : (
          <>
            <TicketTable tickets={tickets} basePath="/tickets" />
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
