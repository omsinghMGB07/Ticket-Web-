import {
  AlertCircle,
  CheckCircle2,
  CircleDot,
  Clock,
  Flame,
  Lock
} from 'lucide-react';
import { formatLabel } from '../../utils/formatters';

const STATUS_ICONS = {
  open: CircleDot,
  in_progress: Clock,
  resolved: CheckCircle2,
  closed: Lock
};

export function StatusBadge({ status }) {
  const Icon = STATUS_ICONS[status] || CircleDot;
  return (
    <span className={`badge badge-status-${status || 'open'}`}>
      <Icon size={13} />
      <span>{formatLabel(status)}</span>
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const isHigh = priority === 'urgent' || priority === 'high';
  const Icon = priority === 'urgent' ? Flame : isHigh ? AlertCircle : CircleDot;
  return (
    <span className={`badge badge-priority-${priority || 'medium'}`}>
      <Icon size={13} />
      <span>{formatLabel(priority)}</span>
    </span>
  );
}
