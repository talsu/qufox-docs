import { messagesFor } from "../i18n.js";
import { Document, type PageContext } from "../layout.js";

export function NotFoundPage(props: PageContext) {
  const t = messagesFor(props.config.site.locale);
  return (
    <Document config={props.config} href={props.href} title={t.notFoundTitle}>
      <div class="qf-empty-state">
        <h1 class="qf-empty-state__title">{t.notFoundTitle}</h1>
        <p class="qf-empty-state__body">{t.notFoundBody}</p>
        <div class="qf-empty-state__actions">
          <a class="qf-button qf-button--primary" href={props.href("")}>
            {t.backHome}
          </a>
        </div>
      </div>
    </Document>
  );
}
