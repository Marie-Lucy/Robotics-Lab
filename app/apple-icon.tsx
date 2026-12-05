import { ImageResponse } from "next/og";
import { LogoMark } from "@/components/site/LogoMark";

/** Home-screen icon for iOS, rendered in code (no image file). */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#F3E3D6" }}>
        <LogoMark size={128} />
      </div>
    ),
    size,
  );
}
