import {
  ArrowPlate,
  ArrowRight,
  cx,
  FieldLabel,
  Input,
  List,
  ListButton,
  ListItem,
} from "judgeline";
import { useState } from "react";
import { useChartSimilarity } from "../../chartSimilarity";
import { useT } from "../../i18n";
import type { Messages } from "../../i18n/messages";
import { type RankingResult, type TargetSuggestion, targetSuggestions } from "../../metrics";
import { Difficulty, Section } from "../primitives";

const recommended = (suggestion: TargetSuggestion) =>
  suggestion.reach === "likely" && suggestion.similarTo !== undefined;

function expectation(t: Messages, suggestion: TargetSuggestion) {
  const { expectedAccuracy, similarTo, reach } = suggestion;
  if (expectedAccuracy === undefined) return undefined;
  return [
    recommended(suggestion) && t.overview.recommended,
    suggestion.isNew && t.common.notPlayedYet,
    t.overview.typically(expectedAccuracy.toFixed(2)),
    similarTo &&
      t.overview.playsLike(similarTo.title, similarTo.level, similarTo.accuracy.toFixed(2)),
    reach === "stretch" && t.overview.stretch,
  ]
    .filter(Boolean)
    .join(" ");
}

export function NextTarget({
  ranking,
  onPick,
}: {
  ranking: RankingResult;
  onPick: (key: string, accuracy: string) => void;
}) {
  const t = useT();
  // until one is typed, the target follows the RKS
  const [typed, setTyped] = useState<string>();
  const target =
    typed ?? Math.min(20, Math.ceil((ranking.rankingScore + 0.01) * 100) / 100).toFixed(2);
  const valid = target !== "" && Number(target) >= 0 && Number(target) <= 20;
  const similarity = useChartSimilarity();
  const candidates = valid ? targetSuggestions(ranking, Number(target), { similarity }) : [];
  return (
    <Section
      aria-label={t.overview.nextTarget}
      title={t.overview.nextTarget}
      end={
        <span className="flex items-center gap-3.5">
          <FieldLabel htmlFor="target-rks" className="text-dim text-sm">
            {t.overview.targetRks}
          </FieldLabel>
          <Input
            id="target-rks"
            aria-label={t.overview.targetRksLabel}
            type="number"
            min="0"
            max="20"
            step="0.01"
            value={target}
            onChange={(e) => setTyped(e.target.value)}
            className="w-24"
          />
        </span>
      }
    >
      {!valid ? (
        <p className="text-dim">{t.overview.targetRange}</p>
      ) : candidates.length ? (
        <List className="scroll-thin max-h-75 max-md:transform-none md:mx-6 max-md:[&_.upright]:transform-none">
          {candidates.map((candidate) => (
            <ListItem key={candidate.key} className="animate-slide-in stagger">
              <ListButton
                title={expectation(t, candidate)}
                onClick={() => onPick(candidate.key, candidate.targetAccuracy.toFixed(2))}
                className="gap-3 max-md:px-3"
              >
                <span
                  className={cx(
                    "min-w-0 flex-1 truncate",
                    // gold, like the game's highlighted notes
                    recommended(candidate) &&
                      "text-shadow-[0_0_0.625rem_rgb(255_238_110/0.7),0_0_3px_rgb(255_238_110/0.45)]",
                  )}
                >
                  {candidate.title}
                </span>
                <Difficulty level={candidate.level} />
                <span className="whitespace-nowrap text-end max-md:text-sm md:w-38">
                  <span className="text-dim max-md:hidden">
                    {candidate.isNew ? t.overview.new : `${candidate.accuracy.toFixed(2)}%`}
                  </span>{" "}
                  – {candidate.targetAccuracy.toFixed(2)}%
                </span>
                <ArrowPlate>
                  <ArrowRight className="size-5" />
                </ArrowPlate>
              </ListButton>
            </ListItem>
          ))}
        </List>
      ) : (
        <p className="text-dim">
          {Number(target) <= ranking.rankingScore ? t.overview.reached : t.overview.noImprovement}
        </p>
      )}
    </Section>
  );
}
