import { ArrowPlate, ArrowRight, SettingLink, Settings } from "../../src";

export default function SettingLinkCase() {
  return (
    <Settings>
      <SettingLink href="https://docs.phigros.tools">
        <span>Open the docs</span>
        <ArrowPlate>
          <ArrowRight className="size-5" />
        </ArrowPlate>
      </SettingLink>
    </Settings>
  );
}
