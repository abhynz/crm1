import { formatCallbackWhen } from "../datetime";
import type { LeadActivity } from "../types";
import {
  activityTitle,
  statusBadgeClass,
  statusLabel,
} from "../types";

interface Props {
  items: LeadActivity[];
}

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function ActivityTimeline({ items }: Props) {
  if (items.length === 0) {
    return <p className="timeline-empty">No history yet.</p>;
  }

  return (
    <ol className="timeline">
      {items.map((item) => (
        <li key={item.id} className={`timeline-item timeline-${item.type}`}>
          <div className="timeline-dot" aria-hidden />
          <div className="timeline-body">
            <TimelineContent item={item} />
            <time className="timeline-time" dateTime={item.createdAt}>
              {formatWhen(item.createdAt)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Detail({ item }: { item: LeadActivity }) {
  if (item.type === "status_change" && item.fromStatus && item.toStatus) {
    return (
      <p className="timeline-detail">
        <span className={`badge badge-sm ${statusBadgeClass(item.fromStatus)}`}>
          {statusLabel(item.fromStatus)}
        </span>
        <span className="timeline-arrow">→</span>
        <span className={`badge badge-sm ${statusBadgeClass(item.toStatus)}`}>
          {statusLabel(item.toStatus)}
        </span>
      </p>
    );
  }
  if (item.type === "callback_scheduled" && item.callbackAt) {
    return (
      <p className="timeline-detail">
        {formatCallbackWhen(item.callbackAt)}
      </p>
    );
  }
  if (item.note) {
    return <p className="timeline-note">{item.note}</p>;
  }
  if (item.type === "profile_updated" && item.meta) {
    return (
      <p className="timeline-detail timeline-meta">
        {Object.entries(item.meta)
          .map(([k, v]) => `${k}: ${v}`)
          .join(" · ")}
      </p>
    );
  }
  return null;
}

function TimelineContent({ item }: { item: LeadActivity }) {
  return (
    <>
      <div className="timeline-title">{activityTitle(item)}</div>
      <Detail item={item} />
    </>
  );
}