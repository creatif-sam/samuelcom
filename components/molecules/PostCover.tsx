import Image from "next/image";
import styles from "./PostCover.module.css";

/**
 * Blog post cover: always shows the whole picture, whatever its shape.
 * The photo keeps its own proportions up to a height cap; any space left at
 * the sides is filled with a soft, blurred copy of the same photo.
 */
export function PostCover({ src, alt }: { src: string; alt: string }) {
  return (
    <div className={styles.cover}>
      <Image src={src} alt="" aria-hidden fill sizes="100vw" className={styles.backdrop} />
      <Image
        src={src}
        alt={alt}
        width={0}
        height={0}
        sizes="100vw"
        priority
        className={styles.photo}
      />
    </div>
  );
}
