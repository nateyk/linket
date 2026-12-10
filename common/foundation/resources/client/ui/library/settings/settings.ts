export interface Settings {
  base_url: string;
  asset_url?: string;
  public_images_url?: string;
  locale?: {
    default?: string;
  };
  dates?: {
    format: string;
    default_timezone: string;
  };
}
