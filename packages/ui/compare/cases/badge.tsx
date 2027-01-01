import { Badge, Bar, Trophy } from "../../src";

export default function BadgeCase() {
  return (
    <Bar>
      <Badge className="text-gold">
        <Trophy />
      </Badge>
    </Bar>
  );
}
