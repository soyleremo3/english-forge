import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/pwa/icon-art";

// Tarayıcı ve manifest ikonları (PWA). Adresler: /icon/192, /icon/512, /icon/maskable.
const ICONS = {
  "192": { size: 192, scale: 1 },
  "512": { size: 512, scale: 1 },
  maskable: { size: 512, scale: 0.78 },
} as const;

type IconId = keyof typeof ICONS;

export function generateImageMetadata() {
  return (Object.keys(ICONS) as IconId[]).map((id) => ({
    id,
    size: { width: ICONS[id].size, height: ICONS[id].size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const key = (await id) as IconId;
  const { size, scale } = ICONS[key] ?? ICONS["192"];
  return new ImageResponse(<IconArt size={size} scale={scale} />, { width: size, height: size });
}
