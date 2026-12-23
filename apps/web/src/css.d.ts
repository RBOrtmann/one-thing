import "react";

declare module "react" {
  /** The custom properties that styles.css reads and a style may set. */
  interface CSSProperties {
    "--turn"?: string | undefined;
    "--drop"?: string | undefined;
  }
}
