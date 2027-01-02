import {
  cx,
  FieldLabel,
  Field as KitField,
  Panel,
  PanelBody,
  PanelFold,
  PanelToggle,
  ToggleButton,
} from "judgeline";
import type { ComponentProps, ReactNode } from "react";

/** the kit's buttons and steps, at the size of the editor */
export const SMALL = "min-h-8 px-3.5 text-[0.9375rem] pointer-coarse:min-h-10";
/** a Press that only shows an icon */
export const ICON = "w-8.5 shrink-0 px-0";
/** a FileUploadButton beside other buttons */
export const UPLOAD = "plate-fill text-white hover:plate-white hover:text-ink";
/** buttons or pressed things side by side */
export const ROW = "flex flex-wrap items-center gap-2";
/** the fields of a sheet, as many as there's room for */
export const FIELDS =
  "grid basis-full grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-4 gap-y-2";

/** A button that is white while pressed: a tool, a mode, a row to pick. Unlike the kit's radios it leaves the arrows and
 * Space to the editor's commands. */
export const Press = (props: ComponentProps<typeof ToggleButton>) => (
  <ToggleButton look="tool" {...props} />
);

/** A row to pick: what it is, then what's said of it at its end. */
export function Pick({
  aside,
  className,
  children,
  ...props
}: { aside: ReactNode } & ComponentProps<typeof ToggleButton>) {
  return (
    <Press {...props} className={cx("w-full justify-between px-5", className)}>
      {children}
      <span className="shrink-0 opacity-65">{aside}</span>
    </Press>
  );
}

/** A control under its label. */
export function Labeled({
  label,
  className,
  children,
}: {
  label: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <KitField
      className={cx("min-w-0 content-start sm:grid-cols-1 sm:*:not-first:col-start-1", className)}
    >
      <FieldLabel className="text-dim text-sm">{label}</FieldLabel>
      {children}
    </KitField>
  );
}

/** What is rarely needed, closed until asked for. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel className="basis-full">
      <PanelFold>
        <PanelToggle className="min-h-9 text-sm">{title}</PanelToggle>
        <PanelBody className="grid gap-3 px-4 py-3">{children}</PanelBody>
      </PanelFold>
    </Panel>
  );
}
