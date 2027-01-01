import { useState } from "react";
import { Calendar, Clock } from "../../src";

const QUARTER = 15 * 60_000;
const NOW = new Date(Math.ceil(Date.now() / QUARTER) * QUARTER);

export default function Moment() {
  const [when, setWhen] = useState(NOW);
  const picked = { value: when, onValueChange: setWhen, min: NOW, locale: "en" };
  return (
    <div className="grid grid-cols-2 gap-8 px-2 pt-6">
      <Calendar {...picked} label="Day" previousLabel="Previous month" nextLabel="Next month" />
      <div className="grid content-start gap-4">
        <output className="text-center text-lg">
          {when.toLocaleString("en", {
            weekday: "short",
            month: "short",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          })}
        </output>
        <Clock {...picked} hourLabel="Hour" minuteLabel="Minute" />
      </div>
    </div>
  );
}
