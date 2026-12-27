import { Card, PageShell } from '../../components';
import { LEGAL_DOCS } from '../../content/legal';
import type { LegalDoc } from '../../content/legal';

/**
 * A legal page (Terms of Use or Privacy Policy) as a simple scrolling read. The text comes from
 * content/legal.ts; nothing here knows what it says. It imports no 3D code.
 * @param props.doc - which document to show
 * @param props.onBack - return to where the player came from
 */
export function LegalScreen({ doc, onBack }: { doc: LegalDoc['id']; onBack: () => void }) {
  const page = LEGAL_DOCS[doc];
  return (
    <PageShell title={page.title} icon={doc === 'terms' ? 'doc' : 'lock'} onBack={onBack}>
      <p className="m-0 mb-4 text-note font-black uppercase tracking-wide text-turquoise">
        Version {page.version} <span aria-hidden>&middot;</span> Updated <time dateTime={page.updated}>{page.updated}</time>
      </p>
      <Card className="select-text px-6 py-6 text-[1.25rem] font-semibold leading-relaxed sm:px-9">
        <div className="flex flex-col gap-6">
          {page.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="m-0 mb-2 text-label font-black uppercase tracking-wide text-sea">{section.heading}</h2>
              {section.paragraphs?.map((text) => (
                <p key={text} className="m-0 mb-2 last:mb-0">
                  {text}
                </p>
              ))}
              {section.bullets && (
                <ul className="m-0 flex list-disc flex-col gap-1 pl-6">
                  {section.bullets.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Card>
    </PageShell>
  );
}
