import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/pwa/icon-art";

// iPhone "Ana Ekrana Ekle" ikonu: 180×180, şeffaflık yok, köşeleri iOS yuvarlar.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<IconArt size={180} scale={0.92} />, size);
}
