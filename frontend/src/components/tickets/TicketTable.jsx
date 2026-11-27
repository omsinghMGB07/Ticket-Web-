import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { formatLabel, formatRelativeTime } from '../../utils/formatters';
import { PriorityBadge, StatusBadge } from '../common/StatusBadge';

export default function TicketTable({ tickets, basePath = '/tickets', showRequester = false }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Subject</th>
            {showRequester && <th>Requester</th>}
            <th>Category</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Updated</th>
            <th style={{ textAlign: 'right' }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket._id}>
              <td>
                <Link to={`${basePath}/${ticket._id}`} className="ticket-subject-link">
                  {ticket.subject}
                </Link>
                <div className="muted-subtext">
                  {ticket.description?.length > 72
                    ? `${ticket.description.slice(0, 72)}...`
                    : ticket.description}
                </div>
              </td>
              {showRequester && (
                <td>
                  <div>{ticket.createdBy?.name || 'Unknown'}</div>
                  <div className="muted-subtext">{ticket.createdBy?.email || ''}</div>
                </td>
              )}
              <td>{formatLabel(ticket.category)}</td>
              <td>
                <StatusBadge status={ticket.status} />
              </td>
              <td>
                <PriorityBadge priority={ticket.priority} />
              </td>
              <td className="muted-subtext">{formatRelativeTime(ticket.updatedAt)}</td>
              <td style={{ textAlign: 'right' }}>
                <Link to={`${basePath}/${ticket._id}`} className="btn btn-secondary btn-sm">
                  <span>View</span>
                  <ArrowRight size={14} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
