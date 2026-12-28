export type UserRole = 'customer' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  description: string;
  icon_name: string;
  image_url: string;
  banner_url: string;
  sort_order: number;
  is_visible: boolean;
  created_at: string;
  subcategories?: Category[];
}

export interface ProductRequiredField {
  key: string;
  label: string;
  placeholder: string;
  required: boolean;
  type: 'text' | 'email' | 'number' | 'select';
  options?: string[];
}

export interface ProductPackage {
  id: string;
  label: string;
  price: number;
  discount_price: number | null;
  duration_or_amount: string;
}

export type ProductType = 'game_topup' | 'subscription' | 'digital_product';
export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type DeliveryMethod = 'manual' | 'digital_code' | 'api_future';
export type ProductStatus = 'active' | 'draft' | 'archived';

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  category_id: number;
  subcategory_id: number | null;
  category_name?: string;
  subcategory_name?: string;
  image_url: string;
  price: number;
  discount_price: number | null;
  stock_status: StockStatus;
  product_type: ProductType;
  delivery_method: DeliveryMethod;
  estimated_delivery: string;
  buy_button_text?: string;
  instructions: string;
  status: ProductStatus;
  is_featured: boolean;
  is_bestseller: boolean;
  sort_order: number;
  required_fields: ProductRequiredField[];
  packages: ProductPackage[];
  created_at: string;
  updated_at: string;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface PaymentMethod {
  id: number;
  code: string;
  name: string;
  account_number: string;
  account_type: string;
  instructions: string;
  is_active: boolean;
  sort_order: number;
}

export interface CartItem {
  id: number | string;
  product_id: number;
  package_id: string | null;
  quantity: number;
  custom_inputs: Record<string, string>;
  product?: Product;
}

export type OrderStatus =
  | 'Pending Payment'
  | 'Payment Review'
  | 'Paid'
  | 'Processing'
  | 'Completed'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus = 'unpaid' | 'pending_review' | 'verified' | 'rejected';

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  package_label: string;
  unit_price: number;
  quantity: number;
  custom_inputs: Record<string, string>;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  subtotal: number;
  discount_total: number;
  total_amount: number;
  payment_method_code: string;
  payment_method_name: string;
  transaction_id: string;
  sender_number: string;
  payment_note: string;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  delivery_info: string;
  admin_notes: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface NotificationItem {
  id: number;
  user_id: number;
  order_id: number | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface SupportTicket {
  id: number;
  user_id: number | null;
  order_id: number | null;
  order_number?: string | null;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  admin_reply: string;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: number;
  user_id: number | null;
  customer_name: string;
  product_id: number | null;
  product_name?: string;
  rating: number;
  comment: string;
  is_approved: boolean;
  created_at: string;
}

export interface HomepageSectionConfig {
  key: string;
  label: string;
  enabled: boolean;
}

export type PopupAnnouncementMode = 'image_only' | 'image_and_text' | 'text_only';

export interface SiteSettings {
  store_name: string;
  logo_url: string;
  whatsapp_number: string;
  facebook_url: string;
  instagram_url: string;
  how_to_order_video_url: string;
  support_email: string;
  currency_symbol: string;
  currency_space: boolean;
  announcement_text: string;
  announcement_active: boolean;
  popup_enabled: boolean;
  popup_mode: PopupAnnouncementMode;
  popup_image_url: string;
  popup_text: string;
  popup_button_enabled: boolean;
  popup_button_text: string;
  popup_button_url: string;
  meta_pixel_id: string;
  homepage_sections: HomepageSectionConfig[];
}
