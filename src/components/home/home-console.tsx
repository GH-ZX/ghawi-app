"use client";

import { useEffect, useState } from "react";
import { ExternalIcon, MoonIcon, ServiceIcon, SunIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { HOME_SERVICES } from "@/lib/home-links";
import type { ServiceStatus, StatusReport } from "@/lib/home-status";
import { getEffectiveMode, setMode } from "@/lib/theme-client";

const host = (href: string) => new URL(href).host + new URL(href).pathname.replace(/\/$/, "");

const REFRESH_MS = 60_000;

const REASONS = { timeout: "no answer in 5 s", unreachable: "unreachable", database: "database not answering", error: "server error" } as const;

function describe(status: ServiceStatus | undefined): string {
  if (!status) return "Checking…";
  if (status.state === "up") return status.ms === undefined ? "Up" : `Up · ${status.ms} ms`;
  return `Down · ${REASONS[status.reason]}${status.code ? ` (${status.code})` : ""}`;
}

/** The status of every service, checked on load, every minute while the tab is in view, and on return to it. */
function useStatus(): StatusReport | null {
  const [report, setReport] = useState<StatusReport | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/home/status", { cache: "no-store" })
        .then((response) => (response.ok ? (response.json() as Promise<StatusReport>) : null))
        .then((next) => alive && next && setReport(next))
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return report;
}

function Summary({ report }: { report: StatusReport | null }) {
  if (!report) return <span className="home-summary">Checking services…</span>;
  const down = HOME_SERVICES.filter((service) => report.services[service.name]?.state === "down");
  const time = new Date(report.checkedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <span className={`home-summary${down.length ? " home-summary--bad" : ""}`} role="status">
      <span className="home-dot" data-state={down.length ? "down" : "up"} aria-hidden="true" />
      {down.length ? `${down.map((service) => service.name).join(", ")} down` : "All services up"}
      <span className="home-summary__time">· {time}</span>
    </span>
  );
}

/** home.ghawi.app: a card per ghawi service, each opening in its own tab. A plain page, no sign-in. */
export function HomeConsole() {
  const report = useStatus();
  return (
    <div className="admin">
      <header className="admin__bar">
        <div className="admin__bar-inner">
          <span className="admin__brand">
            <Logo height={20} />
            home <span>/ ghawi services</span>
          </span>
          <div className="admin__actions">
            <button
              type="button"
              className="icon-btn press"
              onClick={() => setMode(getEffectiveMode() === "dark" ? "light" : "dark")}
              aria-label="Toggle light and dark"
            >
              <span className="when-light">
                <MoonIcon />
              </span>
              <span className="when-dark">
                <SunIcon />
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="admin__main">
        <Summary report={report} />
        <ul className="home-grid">
          {HOME_SERVICES.map((service) => {
            const status = report?.services[service.name];
            return (
            <li key={service.name} className="home-card" data-state={status?.state ?? "checking"}>
              <a className="home-card__main press" href={service.href} target="_blank" rel="noopener noreferrer">
                <span className="home-card__icon" aria-hidden="true">
                  <ServiceIcon name={service.icon} size={22} />
                </span>
                <span className="home-card__text">
                  <span className="home-card__name">
                    <span className="home-dot" data-state={status?.state ?? "checking"} aria-hidden="true" />
                    {service.name} <ExternalIcon size={14} />
                  </span>
                  <span className="home-card__status">{describe(status)}</span>
                  <span className="home-card__host">{host(service.href)}</span>
                  <span className="home-card__about">{service.about}</span>
                </span>
              </a>
              {service.more?.length ? (
                <div className="home-card__more">
                  {service.more.map((link) => (
                    <a key={link.href} className="btn btn--xs btn--ghost press" href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
