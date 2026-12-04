"use client";

import { useEffect, useRef, useState } from "react";
import { getDictionary, type Lang } from "../i18n";
import { districtIds, objectTypes, type DistrictId, type PlannedObject } from "../lib/calc";
import "./natural-language.css";

interface Props {
  lang: Lang;
  onParsed: (fields: Partial<PlannedObject>, districtId?: DistrictId) => void;
}

export default function NaturalLanguageInput({ lang, onParsed }: Props) {
  const copy = getDictionary(lang).parse;
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "empty" | "review" | "unavailable">("idle");
  const active = useRef<AbortController | null>(null);

  useEffect(() => {
    setStatus("idle");
    return () => active.current?.abort();
  }, [lang]);

  async function parse() {
    if (!text.trim()) {
      setStatus("empty");
      return;
    }
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setStatus("loading");
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.trim(), lang }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error("unavailable");
      const proposal = await response.json();
      if (controller.signal.aborted) return;
      const fields: Partial<PlannedObject> = {};
      if (objectTypes.includes(proposal.type)) fields.type = proposal.type;
      if (Number.isInteger(proposal.floors) && proposal.floors >= 1 && proposal.floors <= 25) fields.floors = proposal.floors;
      if (Number.isInteger(proposal.people) && proposal.people >= 1 && proposal.people <= 10000) fields.people = proposal.people;
      const district = districtIds.includes(proposal.districtId) ? proposal.districtId : undefined;
      if (!district && !Object.keys(fields).length) {
        setStatus("empty");
        return;
      }
      onParsed(fields, district);
      setStatus("review");
    } catch {
      if (!controller.signal.aborted) setStatus("unavailable");
    }
  }

  return (
    <details className="project-description" onToggle={event => {
      if (!event.currentTarget.open) {
        active.current?.abort();
        setStatus("idle");
      }
    }}>
      <summary>{copy.toggle}</summary>
      <textarea maxLength={2000} rows={2} value={text} aria-label={copy.heading}
        placeholder={copy.placeholder} onChange={event => {
          active.current?.abort();
          setText(event.target.value);
          setStatus("idle");
        }} />
      <button type="button" disabled={status === "loading"} onClick={parse}>
        {status === "loading" ? copy.loading : copy.action}
      </button>
      {status !== "loading" && status !== "idle" && <p role="status">{copy[status]}</p>}
    </details>
  );
}
