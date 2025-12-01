---
name: auth
description: "Authentication and authorization context for secure user management"
tags:
  - security
  - critical
globs:
  - src/**/auth/**
  - src/**/session/**
---

## Constraints
!NEVER: plaintext-secrets → Store passwords or tokens in plaintext
!ALWAYS: hash-passwords → Use bcrypt/argon2 for password storage
!ALWAYS: secure-sessions → Use HTTP-only, secure cookies

## Patterns
@USE: jwt-refresh → Short-lived access tokens with refresh tokens
@CRITICAL: timing-attacks → Use constant-time comparison for tokens
@AVOID: custom-crypto → Use established libraries only

## Playbooks
- **New auth route**: Add rate limiting, log auth events
- **Session invalidation**: Invalidate all sessions on password change

## L2
- [ADR-0001: Session Strategy](../../L2/examples/auth/ADR-0001-session-strategy.md) - JWT hybrid approach decision
