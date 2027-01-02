import { ButtonLink } from "judgeline";
import { useT } from "../../i18n";
import type { PlayerProfile } from "../../plays";

export function B30Image({ profile }: { profile: PlayerProfile }) {
  const t = useT();
  if (!profile.top.length) return null;
  // a better play, another RKS or a ban changes its address, so the browser fetches it again
  const scores = profile.top.reduce((sum, play) => sum + play.score, 0);
  const ban = profile.punishment ? `&banned=${profile.punishment.created}` : "";
  return (
    <ButtonLink
      look="glass"
      href={`/og/b30/${profile.player.id}.png?v=${scores}-${profile.rks.toFixed(3)}${ban}`}
      target="_blank"
      rel="noreferrer"
    >
      {t.profile.b30Image}
    </ButtonLink>
  );
}
