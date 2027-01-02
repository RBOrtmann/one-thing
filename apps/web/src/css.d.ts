import "react";

declare module "react" {
  /** The custom properties that styles.css reads and a style may set. */
  interface CSSProperties {
    /** A device's corners and padding, and how far its bolts are from the edges. */
    "--radius"?: string | undefined;
    "--pad"?: string | undefined;
    "--inset"?: string | undefined;
    /** A knob. */
    "--size"?: string | undefined;
    "--angle"?: string | undefined;
    /** A slider. */
    "--level"?: string | undefined;
    "--share"?: string | undefined;
  }
}
