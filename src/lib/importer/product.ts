/** Minimal product shape used when importing details from a product page. */
export type Product = {
  id: string; item_group_id?: string; title: string; description?: string; link: string; image_link?: string; additional_image_links?: string[];
  price?: number; sale_price?: number; currency?: string; availability: 'in stock' | 'out of stock' | 'preorder' | 'backorder';
  condition?: 'new' | 'refurbished' | 'used'; brand?: string; gtin?: string; mpn?: string; google_product_category?: string; product_type?: string;
  color?: string; size?: string; gender?: string; age_group?: string; material?: string;
};
