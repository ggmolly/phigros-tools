import { createRoot } from "react-dom/client";
import "../../../src/styles/fonts.css";
import "./gallery.css";
import { Page } from "./page";

createRoot(document.getElementById("root")!).render(<Page />);
