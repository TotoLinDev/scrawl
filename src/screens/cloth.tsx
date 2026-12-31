import type { Ref } from "react";
import loose from "@/assets/tee.avif";
import fitted from "@/assets/tee-fitted.avif";
import type { Cut } from "@/lib/cut";
import { PRINT } from "@/lib/pen";
import styles from "./cloth.module.css";

/* next/image would serve several sizes; the finished picture needs this exact file. */
/* eslint-disable @next/next/no-img-element */

const TEES: Record<Cut, string> = { women: fitted.src, men: loose.src };

type ClothProps = {
  cut: Cut;
  /** What the picture shows. */
  alt: string;
  /** The canvas is this much smaller than PRINT. */
  scale?: number;
  cloth?: Ref<HTMLImageElement>;
  ink: Ref<HTMLCanvasElement>;
};

/** The blank tee with a canvas on it that only shows on the cloth. Fills the box around it. */
export function Cloth({ cut, alt, scale = 1, cloth, ink }: ClothProps) {
  const tee = TEES[cut];
  return (
    <div className={styles.cloth}>
      <img className={styles.shadow} src={tee} alt="" draggable={false} />
      <img ref={cloth} src={tee} alt={alt} draggable={false} />
      <canvas
        ref={ink}
        width={Math.round(PRINT.width * scale)}
        height={Math.round(PRINT.height * scale)}
        style={{ maskImage: `url("${tee}")`, WebkitMaskImage: `url("${tee}")` }}
      />
    </div>
  );
}
