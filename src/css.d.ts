import "react";

// the custom properties a component sets for its classes
declare module "react" {
  interface CSSProperties {
    [name: `--${string}`]: string | number | undefined;
  }
}
