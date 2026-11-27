import { Activity } from 'lucide-react';
import { formatDateTime, formatLabel } from '../../utils/formatters';
import { EmptyState } from '../common/FeedbackStates';

export default function ActivityTimeline({ activities }) {
  if (!activities || activities.length === 0) {
    return (
      <EmptyState
        title="No activity recorded yet"
        description="Ticket lifecycle events will appear here automatically."
      />
    );
  }

  return (
    <div className="activity-list">
      {activities.map((item) => (
        <div key={item._id} className="activity-item">
          <div className="activity-dot">
            <Activity size={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-role">{formatLabel(item.action.toLowerCase())}</span>
              <span className="muted-subtext">
                by <strong>{item.actor?.name || 'System'}</strong>
              </span>
            </div>
            <div style={{ marginTop: 4, fontSize: '0.9rem' }}>
              {item.description || formatLabel(item.action.toLowerCase())}
            </div>
            <div className="muted-subtext" style={{ marginTop: 2 }}>
              {formatDateTime(item.createdAt)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
