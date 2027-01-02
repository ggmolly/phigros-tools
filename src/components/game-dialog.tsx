import {
  ButtonLink,
  Dialog,
  DialogActions,
  DialogClose,
  DialogHead,
  DialogText,
  DialogTitle,
} from "judgeline";
import { useLocale, useT } from "../i18n";
import { localeUrl } from "../seo";
import { ToButton } from "./links";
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
  return (
    <Dialog modal closedby="any" onClose={onClose}>
      <DialogHead>
        <DialogTitle>{t.gameLink.title}</DialogTitle>
        <DialogClose aria-label={t.ppp.close} />
      </DialogHead>
      <div className="flex items-center gap-5">
        <QrCode
          text={page ? localeUrl(page, locale) : location.href}
          className="w-44 shrink-0 max-sm:w-32"
        />
        <DialogText>{t.gameLink.scan}</DialogText>
      </div>
      <DialogActions>
        <ToButton to="/phigrospp" look="glass">
          {t.ppp.get}
        </ToButton>
        <ButtonLink href={href}>{t.gameLink.here}</ButtonLink>
      </DialogActions>
    </Dialog>
  );
}
