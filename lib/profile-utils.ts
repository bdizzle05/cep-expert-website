import { createClient as createServerClient } from '@/utils/supabase/server'
import { createClient as createBrowserClient } from '@/utils/supabase/client'
import { Profile, CertificationLevel } from '@/types/database'

/**
 * Get the current user's profile (server-side)
 */
export async function getProfile(): Promise<Profile | null> {
  try {
    const supabase = await createServerClient()
    
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      console.error('Error getting user:', userError)
      return null
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (profileError) {
      console.error('Error getting profile:', profileError)
      return null
    }

    return profile as Profile
  } catch (error) {
    console.error('Error in getProfile:', error)
    return null
  }
}

/**
 * Update the current user's certification level (server-side)
 */
export async function updateCertificationLevel(
  certLevel: CertificationLevel
): Promise<Profile | null> {
  try {
    const supabase = await createServerClient()
    
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      console.error('Error getting user:', userError)
      return null
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .update({ 
        cert_level: certLevel,
        updated_at: new Date().toISOString()
      })
      .eq('id', user.id)
      .select()
      .single()

    if (profileError) {
      console.error('Error updating profile:', profileError)
      return null
    }

    return profile as Profile
  } catch (error) {
    console.error('Error in updateCertificationLevel:', error)
    return null
  }
}

/**
 * Client-side profile utilities for use in components
 */
export class ProfileClient {
  private supabase = createBrowserClient()

  /**
   * Get the current user's profile (client-side)
   */
  async getProfile(): Promise<Profile | null> {
    try {
      const { data: { user }, error: userError } = await this.supabase.auth.getUser()
      if (userError || !user) {
        console.error('Error getting user:', userError)
        return null
      }

      const { data: profile, error: profileError } = await this.supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (profileError) {
        console.error('Error getting profile:', profileError)
        return null
      }

      return profile as Profile
    } catch (error) {
      console.error('Error in getProfile:', error)
      return null
    }
  }

  /**
   * Update the current user's certification level (client-side)
   */
  async updateCertificationLevel(certLevel: CertificationLevel): Promise<Profile | null> {
    try {
      const { data: { user }, error: userError } = await this.supabase.auth.getUser()
      if (userError || !user) {
        console.error('Error getting user:', userError)
        return null
      }

      const { data: profile, error: profileError } = await this.supabase
        .from('profiles')
        .update({
          cert_level: certLevel,
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id)
        .select()
        .single()

      if (profileError) {
        console.error('Error updating profile:', profileError)
        return null
      }

      return profile as Profile
    } catch (error) {
      console.error('Error in updateCertificationLevel:', error)
      return null
    }
  }

  /**
   * Update the current user's profile information (client-side)
   */
  async updateProfile(updates: Partial<{
    email?: string | null
    full_name?: string | null
    cert_level?: CertificationLevel
  }>): Promise<Profile | null> {
    try {
      const { data: { user }, error: userError } = await this.supabase.auth.getUser()
      if (userError || !user) {
        console.error('Error getting user:', userError)
        return null
      }

      const { data: profile, error: profileError } = await this.supabase
        .from('profiles')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id)
        .select()
        .single()

      if (profileError) {
        console.error('Error updating profile:', profileError)
        return null
      }

      return profile as Profile
    } catch (error) {
      console.error('Error in updateProfile:', error)
      return null
    }
  }
}