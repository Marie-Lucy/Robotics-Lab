import { ImageResponse } from "next/og";
import { LogoMark } from "@/components/site/LogoMark";

/** The site icon: the chip mark from the header, rendered in code (no image file). */
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#F3E3D6", borderRadius: 14 }}>
        <LogoMark size={56} />
      </div>
    ),
    size,
  );
}
