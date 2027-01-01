import { ModMedia } from "../../../../src/components/mods";
import "../../../../src/styles/mods.css";

export default function Picture() {
  return (
    <ModMedia
      folder="/covers/"
      poster="Glaciaxion.SunsetRay.avif"
      width={360}
      height={210}
      slanted
    />
  );
}
