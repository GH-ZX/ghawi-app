"use client";

import { useState, type FormEvent } from "react";
import type { TextKey } from "@/lib/invite-texts";
import { burst } from "./confetti";

/** What the form needs of a reply sent before. */
export type GuestReply = { attending: boolean; message: string };

type Props = {
  invite: string;
  slug: string;
  /** null on the general link: the guest writes their own name. */
  guestName: string | null;
  existing: GuestReply | null;
  closed: boolean;
  /** The page's phrases, tokens filled in. */
  text: (key: TextKey) => string;
};

type Status = "idle" | "sending" | "sent" | "error";

const ERRORS: Record<string, string> = {
  closed: "تأكيد الحضور مغلق الآن.",
  need_name: "اكتبوا الاسم من فضلكم.",
  rate_limited: "وصلنا عدد كبير من الردود من هذا الجهاز، حاولوا بعد قليل.",
};

/** Yes or no; a no may leave a greeting for the couple, or skip it. */
export function RsvpForm({ invite, slug, guestName, existing, closed, text }: Props) {
  const isGeneral = guestName === null;
  const [attending, setAttending] = useState<boolean | null>(existing ? existing.attending : null);
  const [name, setName] = useState(isGeneral ? "" : (guestName ?? ""));
  const [message, setMessage] = useState(existing?.message ?? "");
  const [status, setStatus] = useState<Status>(existing && !isGeneral ? "sent" : "idle");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (attending === null) return;
    if (isGeneral && !name.trim()) {
      setError(ERRORS.need_name);
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/invite/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invite,
          slug,
          name: name.trim(),
          attending,
          message: attending ? "" : message.trim(),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "failed");
      setStatus("sent");
      setEditing(false);
      if (attending) burst();
    } catch (failure) {
      setStatus("error");
      setError(ERRORS[(failure as Error).message] ?? "تعذّر الإرسال، حاولوا مرة أخرى.");
    }
  }

  if (status === "sent" && !editing) {
    return (
      <div className="rsvp-done">
        <span className="rsvp-done__icon" aria-hidden="true">
          {attending ? "♡" : "✿"}
        </span>
        <h3>{text(attending ? "rsvpYesTitle" : "rsvpNoTitle")}</h3>
        <p>{text(attending ? "rsvpYesText" : "rsvpNoText")}</p>
        {!isGeneral && !closed ? (
          <button type="button" className="iv-link" onClick={() => setEditing(true)}>
            {text("rsvpEdit")}
          </button>
        ) : null}
      </div>
    );
  }

  if (closed) {
    return (
      <div className="rsvp-done">
        <h3>{text("rsvpClosedTitle")}</h3>
        <p>{text("rsvpClosedText")}</p>
      </div>
    );
  }

  return (
    <form className="rsvp" onSubmit={submit} noValidate>
      {isGeneral ? (
        <label className="field">
          <span>{text("rsvpName")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" placeholder={text("rsvpNameHint")} />
        </label>
      ) : null}

      <div className="rsvp__choices" role="radiogroup" aria-label="الحضور">
        <button type="button" role="radio" aria-checked={attending === true} className="choice" onClick={() => setAttending(true)}>
          <span className="choice__mark" aria-hidden="true" />
          {text("rsvpYes")}
        </button>
        <button type="button" role="radio" aria-checked={attending === false} className="choice" onClick={() => setAttending(false)}>
          <span className="choice__mark" aria-hidden="true" />
          {text("rsvpNo")}
        </button>
      </div>

      {attending === false ? (
        <label className="field">
          <span>{text("rsvpGreeting")}</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={400} rows={3} placeholder={text("rsvpGreetingHint")} />
        </label>
      ) : null}

      {error ? (
        <p className="rsvp__error" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" className="iv-btn iv-btn--solid" disabled={attending === null || status === "sending"}>
        {status === "sending" ? "جارٍ الإرسال…" : text("rsvpSend")}
      </button>
    </form>
  );
}
