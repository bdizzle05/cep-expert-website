export type CertificationLevel = 'ECA' | 'Level_2' | 'CEP'

export const CERTIFICATION_LEVELS: Record<CertificationLevel, string> = {
  ECA: 'ECA',
  Level_2: 'Level 2',
  CEP: 'CEP'
} as const

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  cert_level: CertificationLevel
  created_at: string
  updated_at: string | null
}

export interface ProfileInsert {
  id: string
  email?: string | null
  full_name?: string | null
  cert_level?: CertificationLevel
  created_at?: string
  updated_at?: string | null
}

export interface ProfileUpdate {
  email?: string | null
  full_name?: string | null
  cert_level?: CertificationLevel
  updated_at?: string | null
}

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