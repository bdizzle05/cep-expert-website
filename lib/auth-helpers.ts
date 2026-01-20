import { createClient as createServerClient } from '@/utils/supabase/server'
import { createClient as createBrowserClient } from '@/utils/supabase/client'
import { User } from '@supabase/supabase-js'
import { Profile } from '@/types/database'

/**
 * Get the current user (server-side)
 */
export async function getCurrentUser(): Promise<User | null> {
  try {
    const supabase = await createServerClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    
    if (error) {
      console.error('Error getting current user:', error)
      return null
    }
    
    return user
  } catch (error) {
    console.error('Error in getCurrentUser:', error)
    return null
  }
}

/**
 * Get the current user with their profile (server-side)
 */
export async function getCurrentUserWithProfile(): Promise<{ user: User; profile: Profile } | null> {
  try {
    const supabase = await createServerClient()
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    
    if (userError || !user) {
      console.error('Error getting current user:', userError)
      return null
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileError) {
      console.error('Error getting user profile:', profileError)
      return null
    }

    return { user, profile }
  } catch (error) {
    console.error('Error in getCurrentUserWithProfile:', error)
    return null
  }
}

/**
 * Check if user is authenticated (server-side)
 */
export async function isAuthenticated(): Promise<boolean> {
  const user = await getCurrentUser()
  return user !== null
}

/**
 * Validate session and refresh if needed (server-side)
 */
export async function validateSession(): Promise<{ user: User | null; isValid: boolean }> {
  try {
    const supabase = await createServerClient()
    const { data: { user }, error } = await supabase.auth.getUser()
    
    if (error) {
      console.error('Session validation error:', error)
      return { user: null, isValid: false }
    }
    
    return { user, isValid: user !== null }
  } catch (error) {
    console.error('Error in validateSession:', error)
    return { user: null, isValid: false }
  }
}

/**
 * Client-side authentication utilities
 */
export class AuthClient {
  private supabase = createBrowserClient()

  /**
   * Get the current user (client-side)
   */
  async getCurrentUser(): Promise<User | null> {
    try {
      const { data: { user }, error } = await this.supabase.auth.getUser()
      
      if (error) {
        console.error('Error getting current user:', error)
        return null
      }
      
      return user
    } catch (error) {
      console.error('Error in getCurrentUser:', error)
      return null
    }
  }

  /**
   * Sign in with email and password (client-side)
   */
  async signInWithPassword(email: string, password: string) {
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password
      })
      
      if (error) {
        console.error('Sign in error:', error)
        return { user: null, error }
      }
      
      return { user: data.user, error: null }
    } catch (error) {
      console.error('Error in signInWithPassword:', error)
      return { user: null, error }
    }
  }

  /**
   * Sign up with email and password (client-side)
   */
  async signUpWithPassword(email: string, password: string, fullName?: string) {
    try {
      const { data, error } = await this.supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName
          }
        }
      })
      
      if (error) {
        console.error('Sign up error:', error)
        return { user: null, error }
      }
      
      return { user: data.user, error: null }
    } catch (error) {
      console.error('Error in signUpWithPassword:', error)
      return { user: null, error }
    }
  }

  /**
   * Sign out (client-side)
   */
  async signOut() {
    try {
      const { error } = await this.supabase.auth.signOut()
      
      if (error) {
        console.error('Sign out error:', error)
        return { error }
      }
      
      return { error: null }
    } catch (error) {
      console.error('Error in signOut:', error)
      return { error }
    }
  }

  /**
   * Listen to authentication state changes (client-side)
   */
  onAuthStateChange(callback: (event: string, session: any) => void) {
    return this.supabase.auth.onAuthStateChange(callback)
  }

  /**
   * Get current session (client-side)
   */
  async getSession() {
    try {
      const { data: { session }, error } = await this.supabase.auth.getSession()
      
      if (error) {
        console.error('Error getting session:', error)
        return { session: null, error }
      }
      
      return { session, error: null }
    } catch (error) {
      console.error('Error in getSession:', error)
      return { session: null, error }
    }
  }

  /**
   * Check if user is authenticated (client-side)
   */
  async isAuthenticated(): Promise<boolean> {
    const user = await this.getCurrentUser()
    return user !== null
  }
}