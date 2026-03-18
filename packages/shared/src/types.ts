// ---- User ----
export interface User {
  id: string
  email: string
  display_name: string | null
  phone: string | null
  email_verified: boolean
  status: 'active' | 'suspended'
  created_at: string
  updated_at: string
}

// ---- Gateway ----
export interface Gateway {
  id: string
  user_id: string
  name: string
  slug: string
  description: string | null
  upstream_url: string
  path_prefix: string
  allowed_methods: string[]
  inject_headers: Record<string, string>
  default_rate_limit_per_minute: number
  default_rate_limit_per_day: number
  status: 'active' | 'disabled'
  created_at: string
  updated_at: string
}

// ---- ApiKey ----
export interface ApiKey {
  id: string
  gateway_id: string
  user_id: string
  key_prefix: string
  label: string | null
  customer_email: string | null
  rate_limit_per_minute: number | null
  rate_limit_per_day: number | null
  expires_at: string | null
  status: 'active' | 'revoked'
  last_used_at: string | null
  created_at: string
  updated_at: string
}

// ---- Redis cached key info (hot path) ----
export interface CachedKeyInfo {
  gateway_id: string
  user_id: string
  rate_per_min: number
  rate_per_day: number
  expires_at: string | null
  status: 'active' | 'revoked'
  gateway_status: 'active' | 'disabled'
}

// ---- API Response wrappers ----
export interface ApiResponse<T> {
  data: T
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  page_size: number
}

export interface ApiError {
  error: string
  message: string
  details?: { field: string; message: string }[]
}
