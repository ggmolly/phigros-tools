import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";
import { useLocale, useT } from "../i18n";
import { localeUrl } from "../seo";
import { DialogHead } from "./primitives";
import { QrCode } from "./qr";

export default function GameDialog({
  href,
  page,
  onClose,
}: {
  href: string;
  page?: string;
  onClose: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const heading = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => dialog.current!.showModal(), []);
  return (
    <dialog ref={dialog} closedby="any" aria-labelledby={heading} onClose={onClose}>
      <DialogHead id={heading} title={t.gameLink.title} close={t.ppp.close} />
      <div className="game-scan">
        <QrCode text={page ? localeUrl(page, locale) : location.href} />
        <p className="meta">{t.gameLink.scan}</p>
      </div>
      <div className="dialog-actions">
        <Link to="/phigrospp" className="btn btn-ghost">
          {t.ppp.get}
        </Link>
        <a href={href} className="btn">
          {t.gameLink.here}
        </a>
      </div>
    </dialog>
  );
}
