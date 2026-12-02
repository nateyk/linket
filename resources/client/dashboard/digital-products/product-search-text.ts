export type ProductSearchText = {
  seoTitle: string;
  seoDescription: string;
};

export function productSearchPayload(value: Partial<ProductSearchText>) {
  return {
    ...(value.seoTitle !== undefined
      ? {seo_title: value.seoTitle.trim() || null}
      : {}),
    ...(value.seoDescription !== undefined
      ? {seo_description: value.seoDescription.trim() || null}
      : {}),
  };
}

