import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  Lock,
  Ticket
} from 'lucide-react';
import { formatLabel } from '../../utils/formatters';

export default function StatsGrid({ stats }) {
  const byStatus = stats?.byStatus || {};
  const byPriority = stats?.byPriority || {};

  const openCount = stats?.openTickets ?? byStatus.open ?? 0;
  const inProgressCount = stats?.inProgressTickets ?? byStatus.in_progress ?? 0;
  const resolvedCount = stats?.resolvedTickets ?? byStatus.resolved ?? 0;
  const closedCount = stats?.closedTickets ?? byStatus.closed ?? 0;
  const highPriorityCount = stats?.highPriorityTickets ?? byPriority.high ?? 0;
  const urgentPriorityCount = stats?.urgentPriorityTickets ?? byPriority.urgent ?? 0;

  const cards = [
    {
      label: 'Total Tickets',
      value: stats?.totalTickets ?? 0,
      icon: Ticket,
      tone: 'accent'
    },
    {
      label: 'Open Tickets',
      value: openCount,
      icon: CircleDot,
      tone: 'info'
    },
    {
      label: 'In-Progress Tickets',
      value: inProgressCount,
      icon: Clock,
      tone: 'warning'
    },
    {
      label: 'Resolved Tickets',
      value: resolvedCount,
      icon: CheckCircle2,
      tone: 'success'
    },
    {
      label: 'Closed Tickets',
      value: closedCount,
      icon: Lock,
      tone: 'neutral'
    },
    {
      label: 'High-Priority Tickets',
      value: highPriorityCount,
      subtext: urgentPriorityCount > 0 ? `+ ${urgentPriorityCount} urgent` : undefined,
      icon: AlertCircle,
      tone: 'danger'
    }
  ];

  return (
    <>
      <div className="stats-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="stat-card">
              <div>
                <div className="stat-label">{card.label}</div>
                <div className="stat-value">{card.value}</div>
                {card.subtext && <div className="muted-subtext">{card.subtext}</div>}
              </div>
              <div className={`stat-icon stat-icon-${card.tone}`}>
                <Icon size={20} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header" style={{ marginBottom: 12 }}>
          <h3 className="card-title">Priority Breakdown</h3>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {['low', 'medium', 'high', 'urgent'].map((priority) => (
            <span key={priority} className={`badge badge-priority-${priority}`}>
              {formatLabel(priority)}: {byPriority[priority] ?? 0}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
