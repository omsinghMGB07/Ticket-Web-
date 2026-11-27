import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { fetchAdminTickets } from '../../api/adminApi';
import { getApiErrorMessage } from '../../api/axiosClient';
import { EmptyState, ErrorAlert, LoadingState } from '../../components/common/FeedbackStates';
import Pagination from '../../components/common/Pagination';
import TicketFilters from '../../components/tickets/TicketFilters';
import TicketTable from '../../components/tickets/TicketTable';

export default function AllTicketsPage() {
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

      const data = await fetchAdminTickets(params);
      setTickets(data.tickets || []);
      setPagination(data.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load all tickets.'));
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
          <h1 className="page-title">All Tickets</h1>
          <p className="page-subtitle">Browse, search, and filter support tickets submitted across all users.</p>
        </div>
        <Link to="/admin/manage" className="btn btn-primary">
          <SlidersHorizontal size={16} />
          <span>Quick Triage View</span>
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
          <LoadingState message="Loading tickets..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={loadTickets} />
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No tickets match your filters"
            description="Adjust your search query, status, or priority filter."
          />
        ) : (
          <>
            <TicketTable tickets={tickets} basePath="/admin/tickets" showRequester />
            <Pagination pagination={pagination} onPageChange={setPage} />
          </>
        )}
      </div>
    </div>
  );
}
