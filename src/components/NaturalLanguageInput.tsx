"use client";

import { useEffect, useRef, useState } from "react";
import { getDictionary, type Lang } from "../i18n";
import { districtIds, objectTypes, type DistrictId, type PlannedObject } from "../lib/calc";
import { Icon } from "./Icons";
import { extractPdfText, maxDescriptionLength, speechSupported, startDictation } from "./project-input-tools";
import "./natural-language.css";

interface Props {
  lang: Lang;
  onParsed: (fields: Partial<PlannedObject>, districtId?: DistrictId) => void;
}

type Status = "idle" | "loading" | "empty" | "review" | "unavailable"
  | "listening" | "voiceError" | "reading" | "pdfError" | "pdfNoText";

export default function NaturalLanguageInput({ lang, onParsed }: Props) {
  const copy = getDictionary(lang).parse;
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [canDictate, setCanDictate] = useState(false);
  const active = useRef<AbortController | null>(null);
  const stopDictation = useRef<(() => void) | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => setCanDictate(speechSupported()), []);
  useEffect(() => {
    setStatus("idle");
    return () => {
      active.current?.abort();
      stopDictation.current?.();
    };
  }, [lang]);

  async function parse(source = text) {
    if (!source.trim()) {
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
        body: JSON.stringify({ text: source.trim().slice(0, maxDescriptionLength), lang }),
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

  function toggleDictation() {
    if (stopDictation.current) {
      stopDictation.current();
      return;
    }
    active.current?.abort();
    setStatus("listening");
    try {
      stopDictation.current = startDictation(lang, setText, (spoken, error) => {
        stopDictation.current = null;
        if (error || !spoken) setStatus(error ? "voiceError" : "empty");
        else void parse(spoken);
      });
    } catch {
      stopDictation.current = null;
      setStatus("voiceError");
    }
  }

  async function readPdf(file: Blob) {
    active.current?.abort();
    setStatus("reading");
    try {
      const extracted = await extractPdfText(file);
      if (!extracted) {
        setStatus("pdfNoText");
        return;
      }
      setText(extracted);
      await parse(extracted);
    } catch {
      setStatus("pdfError");
    }
  }

  async function useSample() {
    setStatus("reading");
    try {
      const response = await fetch(`/samples/qalatwin-project-${lang === "kk" ? "kk" : "ru"}.pdf`);
      if (!response.ok) throw new Error("sample");
      await readPdf(await response.blob());
    } catch {
      setStatus("pdfError");
    }
  }

  const busy = status === "loading" || status === "reading";
  const listening = status === "listening";
  return (
    <details className="project-description" onToggle={event => {
      if (!event.currentTarget.open) {
        active.current?.abort();
        stopDictation.current?.();
        setStatus("idle");
      }
    }}>
      <summary>{copy.toggle}</summary>
      <textarea maxLength={maxDescriptionLength} rows={3} value={text} aria-label={copy.heading}
        placeholder={copy.placeholder} onChange={event => {
          active.current?.abort();
          setText(event.target.value);
          setStatus("idle");
        }} />
      <div className="project-input-actions">
        <button type="button" disabled={busy || listening} onClick={() => parse()}>
          {status === "loading" ? copy.loading : copy.action}
        </button>
        {canDictate && <button type="button" className={"input-tool" + (listening ? " is-listening" : "")}
          aria-pressed={listening} disabled={busy} onClick={toggleDictation} title={copy.voiceNote}>
          <Icon name="mic" size={16}/>{listening ? copy.voiceStop : copy.voice}
        </button>}
        <button type="button" className="input-tool" disabled={busy || listening} onClick={() => fileInput.current?.click()}>
          <Icon name="file" size={16}/>{copy.pdf}
        </button>
        <button type="button" className="input-tool input-sample" disabled={busy || listening} onClick={useSample}>
          {copy.sample}
        </button>
        <input ref={fileInput} type="file" accept="application/pdf,.pdf" hidden onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void readPdf(file);
        }}/>
      </div>
      {status !== "idle" && <p role="status" className={"input-status input-" + status}>
        {status === "loading" ? copy.loading : copy[status]}
      </p>}
    </details>
  );
}
