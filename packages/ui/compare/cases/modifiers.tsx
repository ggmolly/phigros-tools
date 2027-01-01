import { Modifiers } from "../../../../src/components/modifiers";
import "../../../../src/styles/ranks.css";

export default function Mods() {
  return <Modifiers mods={2 | 8 | 16384 | 2097152} />;
}
