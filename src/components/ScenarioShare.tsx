import { useEffect, useRef, useState } from 'react';
import { getDictionary, numberFormatter, type Lang } from '../i18n';
import { maxSharedObjects } from '../lib/share';

type Feedback = { kind: 'copied' | 'manual'; url: string };

export default function ScenarioShare({ lang, url, onShare }: {
  lang: Lang; url: string | null; onShare: () => void;
}) {
  const labels = getDictionary(lang).results;
  const [feedback, setFeedback] = useState<Feedback>();
  const attempt = useRef(0);
  const manualField = useRef<HTMLInputElement>(null);
  const manual = feedback?.kind === 'manual' && Boolean(url);

  useEffect(() => () => { attempt.current++; }, [url]);
  useEffect(() => {
    if (feedback?.kind === 'manual') {
      manualField.current?.focus({ preventScroll: true });
      manualField.current?.select();
    }
  }, [feedback]);

  async function copyLink() {
    if (!url) return;
    const currentAttempt = ++attempt.current;
    onShare();
    try {
      await navigator.clipboard.writeText(url);
      if (attempt.current === currentAttempt) setFeedback({ kind: 'copied', url });
    } catch {
      if (attempt.current === currentAttempt) setFeedback({ kind: 'manual', url });
    }
  }

  let status = '';
  if (!url) status = labels.shareLimit.replace('{n}', numberFormatter(lang, 0).format(maxSharedObjects));
  else if (manual) status = labels.shareManual;
  else if (feedback?.kind === 'copied' && feedback.url === url) status = labels.shareCopied;

  return <div className="scenario-share">
    <button className="qt-secondary" type="button" onClick={copyLink} disabled={!url}>{labels.shareCopy}</button>
    <span className="data-notice" role="status">{status}</span>
    {manual && url && <input ref={manualField} type="text" dir="ltr" readOnly value={url}
      aria-label={labels.shareManual} onFocus={event => event.currentTarget.select()} />}
  </div>;
}
