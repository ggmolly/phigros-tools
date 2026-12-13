"use no memo";

import { WINDOWS } from "../../src/coo";
import type { Locale } from "../../src/i18n/locales";
import { messagesOf } from "../../src/i18n/messages";
import { cached } from "../cache";
import { BINS, FROM, GX, GY, STEP } from "../touches";
import { DIM, drawn, ellipsis, FAINT, Frame, render, row } from "./draw";
import { backdropOf, Stars, type Theme } from "./theme";

const CELL = 23; // a 736×414 screen
const BAR = 4;
const CHART_H = 220;

// the mean and spread of the binned offsets, in ms
export function offsetStats(bins: ArrayLike<number>) {
  let n = 0;
  let sum = 0;
  let squares = 0;
  for (let i = 0; i < BINS; i++) {
    const ms = FROM + (i + 0.5) * STEP;
    n += bins[i]!;
    sum += bins[i]! * ms;
    squares += bins[i]! * ms * ms;
  }
  const mean = n ? sum / n : 0;
  return { n, mean, sd: n ? Math.sqrt(squares / n - mean * mean) : 0 };
}

export const renderTouchCard = cached(
  async ({
    grid,
    bins,
    timing,
    title,
    theme,
    locale,
  }: {
    grid: number[];
    bins: number[];
    timing: number | null;
    // what the touches are of: a replay's chart and score, or how many replays
    title: string;
    theme: Theme;
    locale: Locale;
  }) => {
    const c = messagesOf(locale).discord.card;
    const backdrop = await backdropOf(theme, 1200);
    const most = Math.max(1, ...grid);
    const tallest = Math.max(1, ...bins);
    const { n, mean, sd } = offsetStats(bins);
    const perfect = WINDOWS[0] * 1000;
    const x = (ms: number) => ((ms - FROM) / STEP) * BAR;
    return render(
      <Frame date={new Date()} backdrop={backdrop} locale={locale}>
        {theme.stars && <Stars seed={title} width={1200} height={630} />}
        <div style={{ display: "flex", gap: 40, paddingLeft: 40, marginTop: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: 22, color: FAINT }}>{c.touches}</span>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                width: GX * CELL,
                height: GY * CELL,
                background: "rgba(8,4,12,.6)",
              }}
            >
              {Array.from({ length: GY }, (_, r) => GY - 1 - r).flatMap((gy) =>
                Array.from({ length: GX }, (_, gx) => {
                  const alpha = Math.round(Math.sqrt(grid[gy * GX + gx]! / most) * 8) / 8;
                  return (
                    <div
                      // biome-ignore lint/suspicious/noArrayIndexKey: cells never move
                      key={gy * GX + gx}
                      style={{
                        width: CELL,
                        height: CELL,
                        background: theme.accent,
                        opacity: alpha,
                      }}
                    />
                  );
                }),
              )}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, width: BINS * BAR }}>
            <span style={{ fontSize: 22, color: FAINT }}>{c.timing}</span>
            <div
              style={{
                display: "flex",
                position: "relative",
                alignItems: "flex-end",
                height: CHART_H,
                background: "rgba(8,4,12,.6)",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  left: x(-perfect),
                  width: x(perfect) - x(-perfect),
                  top: 0,
                  height: CHART_H,
                  background: "rgba(255,255,255,.08)",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: x(0),
                  width: 1,
                  top: 0,
                  height: CHART_H,
                  background: "rgba(255,255,255,.5)",
                }}
              />
              {bins.map((count, i) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: bins never move
                  key={i}
                  style={{
                    width: BAR,
                    height: (count / tallest) * (CHART_H - 10),
                    background: theme.accent,
                  }}
                />
              ))}
            </div>
            <div style={{ ...row, justifyContent: "space-between", fontSize: 16, color: DIM }}>
              <span>
                {c.early} {-FROM} ms
              </span>
              <span>
                {c.late} {-FROM} ms
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                marginTop: 16,
                fontSize: 22,
              }}
            >
              {n > 0 && (
                <span>
                  {mean >= 0 ? "+" : ""}
                  {mean.toFixed(1)} ms ± {sd.toFixed(1)} ms
                </span>
              )}
              {timing !== null && (
                <span style={{ color: DIM }}>
                  {c.timing} {timing.toFixed(2)}%
                </span>
              )}
              <span style={{ ...ellipsis, color: DIM, maxWidth: BINS * BAR }}>{title}</span>
            </div>
          </div>
        </div>
      </Frame>,
    );
  },
  drawn,
);
