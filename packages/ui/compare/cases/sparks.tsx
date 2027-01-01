import { useEffect, useState } from "react";
import { Sparks } from "../../src";

export default function SparksCase() {
  const [thrown, setThrown] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setThrown((before) => before + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <Sparks key={thrown} count={16} reach={90} />;
}
