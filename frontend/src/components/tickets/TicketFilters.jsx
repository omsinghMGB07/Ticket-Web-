import { RotateCcw, Search } from 'lucide-react';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from '../../utils/formatters';

export default function TicketFilters({
  search,
  status,
  priority,
  onSearchChange,
  onStatusChange,
  onPriorityChange,
  onReset
}) {
  const hasActiveFilters = Boolean(search || status || priority);

  return (
    <div className="filters-bar">
      <div className="search-input-wrap">
        <Search size={16} />
        <input
          type="search"
          className="input"
          placeholder="Search tickets by subject or description..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Search tickets"
        />
      </div>

      <select
        className="select"
        value={status}
        onChange={(e) => onStatusChange(e.target.value)}
        aria-label="Filter by status"
      >
        <option value="">All Statuses</option>
        {STATUS_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <select
        className="select"
        value={priority}
        onChange={(e) => onPriorityChange(e.target.value)}
        aria-label="Filter by priority"
      >
        <option value="">All Priorities</option>
        {PRIORITY_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      {hasActiveFilters && (
        <button type="button" className="btn btn-secondary" onClick={onReset}>
          <RotateCcw size={15} />
          <span>Clear</span>
        </button>
      )}
    </div>
  );
}
