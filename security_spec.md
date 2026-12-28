# Security Specification — O-Pay Digital Store Firestore Rules

## 1. Data Invariants
1. Public catalog documents (`categories`, `products`, `banners`, `payment_methods`, `site_settings/main`) are readable publicly when visible/active, and writable ONLY by verified administrators (`isAdmin()`).
2. User profiles (`users/{userId}`) strictly isolate PII (`email`, `phone`) to the owning UID or an admin. Self-created profiles must have `role == 'customer'` and `is_active == true`.
3. Orders (`orders/{orderId}`) bind `user_uid == request.auth.uid` on creation, require `payment_status == 'unpaid'` and `order_status == 'Pending Payment'` initially, and allow customers only a narrow `Payment Review` submission (`affectedKeys().hasOnly(...)`) while terminal states remain admin-only.
4. Support tickets, reviews, and notifications enforce `user_uid == request.auth.uid` on creation and strict field/size checks (`maxLength`, bounded lists, `request.time` on `updatedAt`).

## 2. Dirty Dozen Attack Payloads
1. **Shadow Field Injection on Category**: `{ ..., isAdminOverride: true }` -> Rejected by `data.keys().hasOnly(...)`.
2. **Unauthenticated Product Creation**: Anonymous write to `/products/p1` -> Rejected by `isAdmin()`.
3. **Oversized Document ID Poisoning**: Write to `/products/` + 500-char ID -> Rejected by `isValidId()`.
4. **Role Escalation in `/users/{uid}`**: Customer creating profile with `role: 'admin'` -> Rejected by `incoming().role == 'customer'`.
5. **Immutable UID Tampering on Profile Update**: User changing `uid` or `is_active` -> Rejected by `affectedKeys().hasOnly(['name', 'phone', 'updatedAt'])`.
6. **PII Blanket Read on `/users`**: Non-admin calling `list` or `get` on another user's profile -> Rejected by `isOwner(userId) || isAdmin()`.
7. **Order Total Manipulation on Payment Submission**: Customer changing `total_amount` while submitting TrxID -> Rejected by `incoming().total_amount == existing().total_amount` and `affectedKeys().hasOnly(...)`.
8. **Order Status Shortcutting**: Customer updating `order_status` directly to `'Completed'` -> Rejected by `incoming().order_status == 'Payment Review'`.
9. **Terminal Order Tampering**: Customer modifying an order whose `order_status` is `'Completed'` -> Rejected by `existing().order_status in ['Pending Payment', 'Payment Review']`.
10. **Forged Timestamp**: Client writing `updatedAt` with a past date instead of `request.time` -> Rejected by `incoming().updatedAt == request.time`.
11. **Unbounded List Exhaustion**: Product with > 40 packages or invalid element type -> Rejected by `data.packages.size() <= 40`.
12. **Email Spoofing**: Unverified Firebase Auth token (`email_verified == false`) claiming admin email -> Rejected by `request.auth.token.email_verified == true`.
