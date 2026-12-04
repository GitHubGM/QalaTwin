import { getDictionary, languages, type Lang } from '../i18n';

export default function LanguageSwitch({ lang, onChange }: {
  lang: Lang;
  onChange: (next: Lang) => void;
}) {
  const d = getDictionary(lang);
  return (
    <div className="language-switch" role="group" aria-label={d.page.language}>
      {languages.map(code => (
        <button
          type="button"
          key={code}
          lang={code}
          aria-pressed={code === lang}
          onClick={() => onChange(code)}
        >
          {d.language[code]}
        </button>
      ))}
    </div>
  );
}
