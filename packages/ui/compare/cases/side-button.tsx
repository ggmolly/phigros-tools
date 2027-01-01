import { Eye, PlaySolid, SideButton, Star } from "../../src";

export default function SideButtonCase() {
  return (
    <div className="flex justify-end gap-2 overflow-hidden">
      <SideButton aria-label="Watch">
        <Eye />
      </SideButton>
      <SideButton aria-label="Favorite">
        <Star />
      </SideButton>
      <SideButton aria-label="Play" className="before:-end-4">
        <PlaySolid />
      </SideButton>
    </div>
  );
}
