# Implementation Plan: Supabase Auth & User Hierarchy

## Overview

This implementation plan converts the Supabase Auth & User Hierarchy design into discrete coding tasks. Each task builds incrementally toward a complete authentication system with user roles, ensuring proper security, type safety, and testing coverage. The plan follows Next.js App Router patterns with server-side rendering support.

## Tasks

- [x] 1. Environment setup and package installation
  - Create or update `.env.local` file with Supabase configuration
  - Install required dependencies: `@supabase/ssr` and `@supabase/supabase-js`
  - Validate environment variables are accessible
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_



- [ ] 2. Database schema implementation
  - [x] 2.1 Create migration file `002_user_hierarchy.sql`
    - Define `certification_level` enum with values 'ECA', 'Level_2', 'CEP'
    - Create `profiles` table with proper constraints, relationships, and email column
    - Enable Row Level Security on profiles table
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 3.1_

  - [x] 2.2 Implement RLS policies for profiles table
    - Create policy for users to view their own profiles
    - Create policy for users to update their own profiles
    - Create policy for profile insertion during user creation
    - _Requirements: 3.2, 3.3, 3.5_

  - [x] 2.3 Create automatic profile creation trigger
    - Implement `handle_new_user()` function with proper security
    - Create trigger on `auth.users` table for automatic profile creation
    - Set default certification level to 'ECA' and copy email for new users
    - _Requirements: 2.4, 6.1, 6.2, 6.3, 6.4, 6.5_



- [ ] 3. TypeScript type definitions
  - [x] 3.1 Create database type definitions
    - Define `CertificationLevel` type and enum
    - Create `Profile` interface with all required fields
    - Define `Database` interface for Supabase client typing
    - Create insert and update type variants
    - _Requirements: 5.1, 5.2, 5.3, 5.5_



- [ ] 4. Supabase client configuration
  - [x] 4.1 Implement server-side Supabase client
    - Create `utils/supabase/server.ts` with cookie-based session management
    - Configure proper cookie handling for Next.js App Router
    - Implement error handling for server-side operations
    - _Requirements: 4.1, 4.3, 4.5_

  - [x] 4.2 Implement client-side Supabase client
    - Create `utils/supabase/client.ts` with localStorage session management
    - Configure browser client for client components
    - Ensure compatibility with server-side rendering
    - _Requirements: 4.2, 4.4, 4.5_



- [x] 5. Checkpoint - Database and client setup validation
  - Run migration to create database schema
  - Test Supabase client connections from both server and client contexts
  - Verify RLS policies are working correctly
  - Ensure all tests pass, ask the user if questions arise

- [ ] 6. Integration and utility functions
  - [x] 6.1 Create profile management utilities
    - Implement functions to fetch user profiles
    - Create functions to update certification levels
    - Add proper error handling and type safety
    - _Requirements: 3.2, 3.3, 5.1, 5.2_

  - [x] 6.2 Implement authentication helpers
    - Create utilities for getting current user
    - Add session validation functions
    - Implement logout functionality
    - _Requirements: 4.1, 4.2, 4.3, 4.4_



- [ ] 7. Final validation and testing
  - [x] 7.1 Run complete test suite
    - Execute all unit tests and property-based tests
    - Verify database constraints and RLS policies
    - Test authentication flows end-to-end
    - _Requirements: All requirements_

  - [x] 7.2 Validate environment configuration
    - Test application startup with and without environment variables
    - Verify error messages are clear and helpful
    - Confirm all dependencies are properly installed
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [x] 8. Final checkpoint - Complete system validation
  - Ensure all tests pass and system is fully functional
  - Verify security policies are enforced correctly
  - Confirm type safety is maintained throughout
  - Ask the user if questions arise

## Notes

- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation and user feedback
- Database migration should be run in a development environment first
- All Supabase clients use the `@supabase/ssr` package for proper SSR support
- Email column added to profiles table to mirror auth.users email