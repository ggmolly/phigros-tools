import { Cover, Setting, Settings } from "../../src";

export default function SettingRow() {
  return (
    <Settings>
      <Setting>
        <Cover className="h-20 w-36">
          <img src="/covers/Glaciaxion.SunsetRay.avif" alt="Glaciaxion" />
        </Cover>
      </Setting>
    </Settings>
  );
}
