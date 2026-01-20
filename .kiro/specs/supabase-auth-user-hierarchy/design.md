# Design Document: Supabase Auth & User Hierarchy

## Overview

This design implements a secure authentication and user hierarchy system for a Next.js application using Supabase Auth. The system manages three certification levels (ECA, Level 2, CEP) through a profiles table that automatically synchronizes with Supabase's authentication system. The implementation leverages Next.js App Router with server-side rendering capabilities, ensuring both security and performance.

The architecture follows Supabase's recommended patterns for SSR integration using the `@supabase/ssr` package, which provides proper cookie-based session management for both client and server-side operations. The system implements Row Level Security (RLS) policies to ensure users can only access their own profile data, maintaining data isolation and security.

## Architecture

### High-Level Architecture

```mermaid
graph TB
    subgraph "Next.js Application"
        CC[Client Components]
        SC[Server Components]
        API[API Routes]
        MW[Middleware]
    end
    
    subgraph "Supabase Clients"
        BC[Browser Client]
        SRC[Server Client]
    end
    
    subgraph "Supabase Backend"
        AUTH[Auth Service]
        DB[(PostgreSQL Database)]
        RLS[Row Level Security]
    end
    
    subgraph "Database Tables"
        USERS[auth.users]
        PROFILES[public.profiles]
        ENUM[certification_level enum]
    end
    
    CC --> BC
    SC --> SRC
    API --> SRC
    MW --> SRC
    
    BC --> AUTH
    SRC --> AUTH
    BC --> DB
    SRC --> DB
    
    DB --> RLS
    RLS --> PROFILES
    PROFILES --> USERS
    PROFILES --> ENUM
    
    AUTH -.->|Auto-trigger| PROFILES
```

### Session Management Flow

```mermaid
sequenceDiagram
    participant Browser
    participant NextJS
    participant Middleware
    participant Supabase
    
    Browser->>NextJS: Request with cookies
    NextJS->>Middleware: Process request
    Middleware->>Supabase: Validate session
    Supabase-->>Middleware: Session status
    
    alt Valid Session
        Middleware->>NextJS: Continue with user context
        NextJS-->>Browser: Render authenticated content
    else Invalid/Expired Session
        Middleware->>Supabase: Refresh token
        Supabase-->>Middleware: New tokens
        Middleware->>NextJS: Set new cookies
        NextJS-->>Browser: Render with refreshed session
    end
```

## Components and Interfaces

### Environment Configuration

The system requires two environment variables stored in `.env.local`:

```typescript
// Environment variables interface
interface SupabaseConfig {
  url: string;           // NEXT_PUBLIC_SUPABASE_URL
  anonKey: string;       // NEXT_PUBLIC_SUPABASE_ANON_KEY
}
```

### Supabase Client Utilities

#### Browser Client (`utils/supabase/client.ts`)

```typescript
import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database'

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

#### Server Client (`utils/supabase/server.ts`)

```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { Database } from '@/types/database'

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Server component - cookies cannot be set
          }
        },
      },
    }
  )
}
```

### Database Schema Interfaces

#### Certification Level Enum

```typescript
export type CertificationLevel = 'ECA' | 'Level_2' | 'CEP'

export const CERTIFICATION_LEVELS: Record<CertificationLevel, string> = {
  ECA: 'ECA',
  Level_2: 'Level 2',
  CEP: 'CEP'
} as const
```

#### Profile Interface

```typescript
export interface Profile {
  id: string
  user_id: string
  certification_level: CertificationLevel
  created_at: string
  updated_at: string
}

export interface ProfileInsert {
  user_id: string
  certification_level?: CertificationLevel
}

export interface ProfileUpdate {
  certification_level?: CertificationLevel
  updated_at?: string
}
```

#### Database Type Definitions

```typescript
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: ProfileInsert
        Update: ProfileUpdate
      }
    }
    Enums: {
      certification_level: CertificationLevel
    }
  }
}
```

## Data Models

### Database Schema Design

#### Certification Level Enum

```sql
CREATE TYPE certification_level AS ENUM ('ECA', 'Level_2', 'CEP');
```

This enum defines the three certification levels in the user hierarchy. The enum ensures data integrity by restricting values to only valid certification levels.

#### Profiles Table

```sql
CREATE TABLE public.profiles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  certification_level certification_level DEFAULT 'ECA' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  
  CONSTRAINT profiles_user_id_unique UNIQUE (user_id)
);
```

**Design Decisions:**
- **UUID Primary Key**: Uses `gen_random_uuid()` for better distribution and security
- **Foreign Key Constraint**: Links to `auth.users(id)` with CASCADE delete to maintain referential integrity
- **Unique Constraint**: Ensures one profile per user
- **Default Values**: New users start with 'ECA' certification level
- **Timestamps**: Automatic tracking of creation and modification times

### Row Level Security Implementation

#### Enable RLS

```sql
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
```

#### Security Policies

**Select Policy - Users can view their own profile:**
```sql
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = user_id);
```

**Update Policy - Users can update their own profile:**
```sql
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id);
```

**Insert Policy - System can create profiles (handled by trigger):**
```sql
CREATE POLICY "Enable insert for authenticated users only" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);
```

### Automatic Profile Creation

#### Trigger Function

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, certification_level)
  VALUES (NEW.id, 'ECA');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

#### Trigger Definition

```sql
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

**Security Considerations:**
- Function uses `SECURITY DEFINER` to run with elevated privileges
- Trigger ensures every authenticated user gets a profile
- Default certification level is 'ECA' for new users
- Atomic operation - if profile creation fails, user creation is rolled back

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Now I need to analyze the acceptance criteria to determine which ones can be tested as properties. Let me use the prework tool to analyze the testability of each acceptance criterion.

Based on the prework analysis, I'll now convert the testable acceptance criteria into correctness properties:

**Property 1: Automatic Profile Creation**
*For any* user created through Supabase Auth, the system should automatically create a corresponding profile record in the profiles table
**Validates: Requirements 2.4, 6.1**

**Property 2: Profile Query Isolation**
*For any* authenticated user querying the profiles table, the system should only return that user's own profile record and no other profiles
**Validates: Requirements 3.2**

**Property 3: Profile Update Isolation**
*For any* authenticated user attempting to update profile records, the system should only allow updates to that user's own profile record
**Validates: Requirements 3.3**

**Property 4: Referential Integrity Enforcement**
*For any* attempt to create or modify profile records, the system should enforce referential integrity between profiles.user_id and auth.users.id
**Validates: Requirements 3.5**

**Property 5: Trigger Correctness**
*For any* new user created in auth.users, the automatically created profile should have certification_level set to 'ECA', user_id matching the auth user's id, and both created_at and updated_at timestamps properly set
**Validates: Requirements 6.2, 6.3, 6.4**

## Error Handling

### Environment Configuration Errors

The system implements comprehensive error handling for missing or invalid environment variables:

```typescript
// Environment validation utility
export function validateEnvironment(): SupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  
  if (!url) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable')
  }
  
  if (!anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable')
  }
  
  return { url, anonKey }
}
```

### Database Operation Errors

**Profile Creation Failures:**
- Transaction rollback ensures atomicity between user and profile creation
- Detailed error logging for debugging trigger failures
- Graceful handling of constraint violations

**RLS Policy Violations:**
- Clear error messages when users attempt unauthorized access
- Proper HTTP status codes (403 Forbidden) for policy violations
- Audit logging for security monitoring

### Client Configuration Errors

**Server Client Errors:**
- Cookie access failures in server components
- Session refresh failures and retry logic
- Network connectivity issues with Supabase

**Browser Client Errors:**
- LocalStorage access failures
- Session persistence issues
- Cross-origin request handling

## Testing Strategy

### Dual Testing Approach

The testing strategy employs both unit tests and property-based tests to ensure comprehensive coverage:

**Unit Tests:**
- Specific examples and edge cases
- Environment configuration validation
- Database schema verification
- Client utility function testing
- Error condition handling

**Property-Based Tests:**
- Universal properties across all inputs
- Security policy enforcement
- Data integrity constraints
- Trigger behavior validation
- Session management correctness

### Property-Based Testing Configuration

**Testing Library:** We'll use a property-based testing library appropriate for the JavaScript/TypeScript ecosystem (such as fast-check for Node.js testing).

**Test Configuration:**
- Minimum 100 iterations per property test to ensure thorough coverage
- Each property test references its corresponding design document property
- Tag format: **Feature: supabase-auth-user-hierarchy, Property {number}: {property_text}**

**Property Test Implementation Requirements:**
- Each correctness property must be implemented by a single property-based test
- Tests should generate random but valid inputs to verify universal properties
- Property tests focus on invariants that must hold across all valid system states
- Unit tests complement property tests by covering specific examples and edge cases

### Test Coverage Areas

**Database Layer:**
- Schema validation and constraint enforcement
- RLS policy effectiveness
- Trigger functionality and atomicity
- Migration script correctness

**Client Layer:**
- Supabase client configuration and functionality
- Session management across server/client boundaries
- Environment variable handling
- TypeScript type safety enforcement

**Integration Layer:**
- End-to-end authentication flows
- Profile creation and management workflows
- Error handling and recovery scenarios
- Security boundary enforcement

The combination of unit and property-based tests ensures both concrete bug detection and verification of general system correctness across all possible inputs and states.