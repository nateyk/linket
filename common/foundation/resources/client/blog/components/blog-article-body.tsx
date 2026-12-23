interface Props {
  html: string;
}

import './blog-reading.css';

export function BlogArticleBody({html}: Props) {
  return (
    <div
      className="prose prose-base max-w-none wrap-break-word dark:prose-invert md:prose-lg [&_a]:underline [&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24 [&_p]:leading-[1.85] [&_li]:leading-[1.8] [&_img]:h-auto"
      dangerouslySetInnerHTML={{__html: html}}
    />
  );
}
