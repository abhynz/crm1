import { useEffect, useState } from "react";
import * as api from "../api";
import { formatCallbackWhen } from "../datetime";
import type { TodayAction } from "../types";
import { phoneTelUri } from "../types";

interface Props {
  onOpenLead: (leadId: string) => void;
  refreshKey: number;
}

const REASON_LABEL: Record<string, string> = {
  overdue_callback: "Overdue",
  callback_today: "Today",
  callback_tomorrow: "Tomorrow",
  new_untouched: "New",
  no_response_retry: "Retry",
};

function ActionList({
  items,
  onOpenLead,
  emptyHint,
}: {
  items: TodayAction[];
  onOpenLead: (id: string) => void;
  emptyHint: string;
}) {
  if (items.length === 0) {
    return <p className="section-hint queue-empty">{emptyHint}</p>;
  }

  return (
    <ul className="today-list">
      {items.map((item) => {
        const tel = phoneTelUri(item.lead.phone);
        const urgent =
          item.reason === "overdue_callback" || item.reason === "callback_today";
        return (
          <li
            key={`${item.reason}-${item.lead.id}`}
            className={`today-item${urgent ? " today-item-urgent" : ""}`}
          >
            <button
              type="button"
              className="today-open"
              onClick={() => onOpenLead(item.lead.id)}
            >
              <span className={`today-tag tag-${item.reason}`}>
                {REASON_LABEL[item.reason] ?? item.reason}
              </span>
              <span className="today-title">{item.title}</span>
              <span className="today-sub">{item.subtitle}</span>
              {item.lead.callbackAt && (
                <span className="today-when">
                  {formatCallbackWhen(item.lead.callbackAt)}
                </span>
              )}
            </button>
            <div className="today-item-actions">
              {tel && (
                <a className="btn btn-primary btn-icon" href={tel}>
                  Call
                </a>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => onOpenLead(item.lead.id)}
              >
                Open
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TodayActions({ onOpenLead, refreshKey }: Props) {
  const [today, setToday] = useState<TodayAction[]>([]);
  const [tomorrow, setTomorrow] = useState<TodayAction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([api.fetchTodayActions(), api.fetchTomorrowActions()])
      .then(([todayData, tomorrowData]) => {
        if (cancelled) return;
        setToday(todayData);
        setTomorrow(tomorrowData);
      })
      .catch(() => {
        if (!cancelled) {
          setToday([]);
          setTomorrow([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (loading) {
    return (
      <section className="action-queues">
        <p className="section-hint">Loading action queues…</p>
      </section>
    );
  }

  return (
    <div className="action-queues">
      <section className="today-panel">
        <div className="section-head">
          <h2>Today&apos;s actions</h2>
          <span className="section-meta">{today.length} tasks</span>
        </div>
        <ActionList
          items={today}
          onOpenLead={onOpenLead}
          emptyHint="No pending tasks for today."
        />
      </section>

      <section className="today-panel today-panel-tomorrow">
        <div className="section-head">
          <h2>Tomorrow</h2>
          <span className="section-meta">{tomorrow.length} scheduled</span>
        </div>
        <ActionList
          items={tomorrow}
          onOpenLead={onOpenLead}
          emptyHint="No callbacks scheduled for tomorrow yet."
        />
      </section>
    </div>
  );
}