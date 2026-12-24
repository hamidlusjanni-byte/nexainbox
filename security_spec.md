# Security Specification — Kuvend Omnichannel & Order Automation

## 1. Data Invariants
1. **No Public Registration ("Pa regjistrim")**: Only the verified Super Admin (`fniki0714@gmail.com` or UID in `/admins/{uid}`) may create or delete `/businesses/{businessId}` documents.
2. **Subscription & Limit Ownership**: Only Super Admin may modify `planName`, `subscriptionStatus`, `monthlyPriceEur`, `orderLimit`, `aiRequestLimit`, `aiTokenLimit`, `expiresAt`, `ownerEmail`, `facebookEnabled`, `instagramEnabled`, `whatsappEnabled`, or reset usage counters.
3. **Monotonic Quota Metering**: Business owners may only increment `ordersUsed` by `+1` up to `orderLimit`, increment `aiRequestsUsed` by `+1` up to `aiRequestLimit`, and increment `aiTokensUsed` by up to `10000` per call up to `aiTokenLimit`, and only when their subscription is `active` or `trial`.
4. **Tenant Isolation**: Conversations, messages, orders, and AI logs under `/businesses/{businessId}` are readable and writable only by the Super Admin or the verified owner whose lowercase email matches the parent business document's `ownerEmail`.
5. **Immutable Identity & Server Timestamps**: `businessId`, `conversationId`, `createdBy`, and `createdAt` cannot be modified after creation. All `createdAt` / `updatedAt` timestamps must equal `request.time`.
6. **Terminal Order Locking**: Orders with `status` equal to `delivered` or `cancelled` cannot be modified by non-admin users.
7. **Strict Validation**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string enforces `.size()` bounds, arrays enforce `.size() <= 20`, and updates use `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-signup**: Non-admin attempts `create /businesses/evil_biz` -> DENIED.
2. **Plan escalation**: Business owner updates `planName: "Ndërmarrje"`, `orderLimit: 99999` -> DENIED.
3. **Counter reset**: Business owner updates `ordersUsed: 0`, `aiRequestsUsed: 0` -> DENIED.
4. **Limit bypass**: Business owner increments `ordersUsed` past `orderLimit` -> DENIED.
5. **Unverified email spoofing**: User with `email: "fniki0714@gmail.com"` and `email_verified: false` reads `/businesses` -> DENIED.
6. **Cross-tenant read**: Owner of `biz_a` attempts `get /businesses/biz_b/orders/ord_1` -> DENIED.
7. **Shadow field injection**: Create message with extra field `isAdmin: true` -> DENIED.
8. **Poisoned ID**: Create order with ID containing spaces or > 128 chars -> DENIED.
9. **Array flooding**: Create order with 500 items in `items` -> DENIED.
10. **Forged timestamp**: Create AI log with backdated `createdAt` -> DENIED.
11. **Terminal order tamper**: Non-admin updates order where existing `status == "delivered"` -> DENIED.
12. **Paused subscription write**: Owner of business with `subscriptionStatus == "paused"` creates order -> DENIED.
