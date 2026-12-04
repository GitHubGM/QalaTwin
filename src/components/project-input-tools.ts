// Browser-only helpers for the experimental project inputs: reading a project passport PDF and dictation.
import type { Lang } from '../i18n';

const pdfModule = '/vendor/pdfjs/pdf.min.mjs';
const pdfWorker = '/vendor/pdfjs/pdf.worker.min.mjs';
const maxPdfBytes = 15 * 1024 * 1024;
export const maxDescriptionLength = 2000;

type TextItem = { str?: string; hasEOL?: boolean };
type PdfJs = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (source: { data: ArrayBuffer }) => { promise: Promise<{
    numPages: number;
    getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: TextItem[] }> }>;
  }> };
};

/** Extracts the text of the first pages with the bundled pdf.js. Scanned PDFs have no text layer and return "". */
export async function extractPdfText(file: Blob, pages = 3): Promise<string> {
  if (file.size > maxPdfBytes) throw new RangeError('pdf_too_large');
  const pdfjs: PdfJs = await import(/* webpackIgnore: true */ pdfModule);
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = '';
  for (let n = 1; n <= Math.min(pdf.numPages, pages); n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    text += items.map(item => (item.str ?? '') + (item.hasEOL ? '\n' : ' ')).join('') + '\n';
  }
  return text.replace(/[ \t]+/g, ' ').replace(/ *\n[\s]*/g, '\n').trim().slice(0, maxDescriptionLength);
}

const speechLocales: Record<Lang, string> = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-US' };

type SpeechResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: SpeechResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export function speechSupported() {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return typeof (w.SpeechRecognition ?? w.webkitSpeechRecognition) === 'function';
}

/**
 * Starts the browser's speech recognition in the interface language (Chrome sends audio to its recognition service).
 * `onText` receives the running transcript; `onDone` the final text, or "" after an error or silence.
 */
export function startDictation(lang: Lang, onText: (text: string) => void, onDone: (text: string, error?: string) => void) {
  const w = window as unknown as Record<string, new () => Recognition>;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  const recognition = new Ctor();
  recognition.lang = speechLocales[lang];
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;
  let transcript = '';
  let failure: string | undefined;
  recognition.onresult = event => {
    transcript = Array.from(event.results, result => result[0]?.transcript ?? '').join(' ').trim();
    onText(transcript);
  };
  recognition.onerror = event => { failure = event.error; };
  recognition.onend = () => onDone(failure ? '' : transcript, failure);
  recognition.start();
  return () => recognition.stop();
}
