import Image from "next/image";
import { cn } from "@/lib/utils";

type AppLogoProps = {
  /** Lato in pixel */
  size?: number;
  className?: string;
};

/** Il logo dell'app: stessa immagine dell'icona sulla schermata Home */
export function AppLogo({ size = 64, className }: AppLogoProps) {
  return (
    <Image
      src="/logo-256.png"
      alt="BodyGrowth"
      width={size}
      height={size}
      priority
      unoptimized
      className={cn("rounded-[22%] shadow-sm", className)}
    />
  );
}
