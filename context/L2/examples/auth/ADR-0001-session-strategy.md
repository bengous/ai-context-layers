# ADR-0001: Session Management Strategy

## Status
Accepted

## Context
We need to decide how to handle user sessions for authentication. The main options are:
1. Server-side sessions (stored in Redis/DB)
2. Stateless JWT tokens
3. Hybrid approach (JWT access + server-side refresh)

## Decision
We chose **hybrid JWT approach**:
- Short-lived access tokens (15 minutes) - stateless, no DB lookup
- Long-lived refresh tokens (7 days) - stored server-side for revocation capability

## Rationale
- **Performance**: Access token validation requires no DB call
- **Security**: Refresh tokens can be revoked immediately
- **Scalability**: Stateless access tokens work across multiple servers

## Consequences
- Must implement token refresh flow in frontend
- Need Redis/DB storage for refresh tokens
- Logout requires invalidating refresh token (not just clearing cookies)

## Implementation Notes
```typescript
// Access token: short-lived, contains user claims
const accessToken = jwt.sign({ userId, roles }, SECRET, { expiresIn: '15m' });

// Refresh token: stored in DB, linked to session
const refreshToken = crypto.randomUUID();
await db.sessions.create({ userId, token: hash(refreshToken), expiresAt });
```

## References
- [L1/examples/auth/AI.md](../../L1/examples/auth/AI.md) - Authentication constraints
