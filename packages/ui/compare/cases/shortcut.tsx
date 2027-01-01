import { EdgeButton, Sliders, Trophy, Users } from "../../src";

export default function Shortcut() {
  return (
    <div className="flex justify-end overflow-hidden pt-5">
      <EdgeButton edge="end" aria-label="Friends">
        <Users />
      </EdgeButton>
      <EdgeButton edge="end" aria-label="Achievements">
        <Trophy />
      </EdgeButton>
      <EdgeButton edge="end" aria-label="Settings">
        <Sliders />
      </EdgeButton>
    </div>
  );
}
