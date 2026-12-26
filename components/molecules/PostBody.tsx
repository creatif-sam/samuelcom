import { splitForMidImage } from "@/lib/blog-content";

/**
 * A post's HTML body with the mid-article image placed in the middle of the text.
 * Falls back to showing the image after the text when the content can't be split.
 */
export function PostBody({ content, midImageUrl, bodyClass, imageClass }: {
  content: string | null;
  midImageUrl: string | null;
  bodyClass: string;
  imageClass: string;
}) {
  const image = midImageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={imageClass} src={midImageUrl} alt="" loading="lazy" decoding="async" />
  ) : null;

  if (!content) return image;

  const parts = image ? splitForMidImage(content) : null;
  if (!parts) {
    return (
      <>
        <div className={bodyClass} dangerouslySetInnerHTML={{ __html: content }} />
        {image}
      </>
    );
  }

  return (
    <>
      <div className={bodyClass} dangerouslySetInnerHTML={{ __html: parts[0] }} />
      {image}
      <div className={bodyClass} dangerouslySetInnerHTML={{ __html: parts[1] }} />
    </>
  );
}
