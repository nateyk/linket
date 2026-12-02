export type ProductSearchText = {
  seoNoindex?: boolean;
  seoTitle: string;
  seoDescription: string;
};

export function productSearchPayload(value: Partial<ProductSearchText>) {
  return {
    ...(value.seoNoindex !== undefined ? {seo_noindex: value.seoNoindex} : {}),
    ...(value.seoTitle !== undefined
      ? {seo_title: value.seoTitle.trim() || null}
      : {}),
    ...(value.seoDescription !== undefined
      ? {seo_description: value.seoDescription.trim() || null}
      : {}),
  };
}

