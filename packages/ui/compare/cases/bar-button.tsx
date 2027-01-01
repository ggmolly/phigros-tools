import { Sliders, Star, Toolbar, ToolbarButton } from "../../src";

export default function BarButton() {
  return (
    <Toolbar aria-label="Songs" className="ms-32 mt-2">
      <ToolbarButton>
        <Star />
        Favorites
      </ToolbarButton>
      <ToolbarButton>
        <Sliders />
        Settings
      </ToolbarButton>
    </Toolbar>
  );
}
