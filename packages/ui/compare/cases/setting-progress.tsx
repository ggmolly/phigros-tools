import { useEffect, useState } from "react";
import { Progress, Settings } from "../../src";

export default function SettingProgress() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setDone((before) => (before + 0.01) % 1), 50);
    return () => clearInterval(timer);
  }, []);
  return (
    <Settings>
      <Progress value={done} aria-label="Download">
        <span>Downloading, {Math.round(done * 100)}%</span>
      </Progress>
      <Progress value={10} max={40} aria-label="song.zip">
        <span>song.zip</span>
        <span>10 / 40 MB</span>
      </Progress>
    </Settings>
  );
}
