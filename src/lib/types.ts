export type EntityType = "shop1" | "shop2" | "family" | "shared";
export type AllocatedEntityType = "shop1" | "shop2" | "family";
export type TransactionType = "income" | "expense" | "transfer";
export type PaymentMethod = "cash" | "bank";

export interface AllocationRuleDTO {
  shop1_pct: number;
  shop2_pct: number;
  family_pct: number;
}

export interface CategoryDTO {
  id: number;
  slug: string | null;
  name: string;
  icon: string;
  type: "income" | "expense";
  default_entity: EntityType;
  ask_shop_picker: boolean;
  default_amortize_months: number;
  sort_order: number;
  is_active?: boolean;
  allocation_rule: AllocationRuleDTO | null;
}

export interface TransactionItemDTO {
  id: number;
  txn_date: string;
  type: TransactionType;
  entity: EntityType;
  category_id: number | null;
  category_name: string;
  category_icon: string;
  amount: number;
  allocated_amount?: number;
  pct_applied?: number;
  payment_method: PaymentMethod;
  amortize_months: number;
  note: string | null;
  source: string;
  created_by: string;
  created_by_role?: "husband" | "wife";
  created_at: string;
}

export interface BootstrapResponse {
  user: {
    id: number;
    username: string;
    display_name: string;
    role: "husband" | "wife";
    default_entity: EntityType;
  };
  categories: CategoryDTO[];
  settings: {
    babysitter_base_fee: number;
    babysitter_meal_fee: number;
  };
  recent_today: TransactionItemDTO[];
}

export const ENTITY_LABELS: Record<EntityType, string> = {
  family: "Gia đình",
  shop1: "Tiệm 1",
  shop2: "Tiệm 2",
  shared: "Chung (T2+Nhà)",
};

export const ENTITY_BADGE_CLASSES: Record<EntityType, string> = {
  family: "bg-sky-50 text-sky-700 border-sky-200",
  shop1: "bg-violet-50 text-violet-700 border-violet-200",
  shop2: "bg-teal-50 text-teal-700 border-teal-200",
  shared: "bg-amber-50 text-amber-700 border-amber-200",
};
