# EDSER Firestore Security Specification

## Data Invariants
1. **Synced Store Catalog (`/synced_products/{productId}`)**:
   - Only verified store admin (`karthikresi6@gmail.com` with `email_verified == true`) can create, update, or delete synced products.
   - Document `id` must match path `{productId}` (`^[a-zA-Z0-9_-]+$`, max 128 chars), and `id` / `createdAt` remain immutable after creation.
   - All URLs (`externalUrl`, `image`) must use safe HTTPS / local paths (no `javascript:` or arbitrary schemes).
   - No ghost/shadow fields permitted (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).
2. **Orders (`/orders/{orderId}`)**:
   - Strictly owned by `request.auth.uid == resource.data.userId`; email fallback requires `email_verified == true`.
   - `orderId`, `userId`, and `total` are immutable once created.
3. **User Profiles (`/users/{userId}`)**:
   - Strictly accessible only to the owning user (`request.auth.uid == userId`).
   - Wishlist array capped at 100 items.
4. **Product Reviews (`/products/{productId}/reviews/{reviewId}`)**:
   - Publicly readable (`allow read`), writeable/editable/deletable only by the verified authenticated author (`userId == request.auth.uid`).
5. **Client Error Logs (`/error_logs/{logId}`)**:
   - Write-once (`create`) from ErrorBoundary with strict field bounds; reads, updates, and deletes are forbidden from client SDKs.

## Adversarial Payloads Tested ("Dirty Dozen")
1. Unauthenticated `create` on `/synced_products/prod_1` -> **DENIED**
2. Non-admin signed-in user `create` on `/synced_products/prod_1` -> **DENIED**
3. Spoofed admin email with `email_verified: false` -> **DENIED**
4. Shadow/ghost field injection (`{ ..., isFeaturedHack: true }`) on `/synced_products/prod_1` -> **DENIED**
5. XSS URL (`externalUrl: "javascript:alert(1)"`) on `/synced_products/prod_1` -> **DENIED**
6. Oversized payload (`title` > 200 chars or `fullDescription` > 4000 chars) -> **DENIED**
7. Invalid document ID (`id` mismatching `{productId}` or > 128 chars) -> **DENIED**
8. Negative price (`price: -5`) on `/synced_products/prod_1` -> **DENIED**
9. Mutating immutable `createdAt` or `id` during `update` -> **DENIED**
10. Cross-user `read` on `/users/other_uid` -> **DENIED**
11. Cross-user `update` on `/orders/EDS-123456` -> **DENIED**
12. Client `read` or `delete` on `/error_logs/err_1` -> **DENIED**
