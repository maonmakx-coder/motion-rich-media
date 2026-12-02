export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_login_attempts: {
        Row: {
          created_at: string
          id: number
          ip: string
          success: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          ip?: string
          success?: boolean
        }
        Update: {
          created_at?: string
          id?: never
          ip?: string
          success?: boolean
        }
        Relationships: []
      }
      complaints: {
        Row: {
          admin_reply: string | null
          attachments: string[]
          created_at: string
          details: string
          id: string
          kind: string
          replied_at: string | null
          status: string
          subject: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string | null
          attachments?: string[]
          created_at?: string
          details: string
          id?: string
          kind?: string
          replied_at?: string | null
          status?: string
          subject: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_reply?: string | null
          attachments?: string[]
          created_at?: string
          details?: string
          id?: string
          kind?: string
          replied_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      course_catalog: {
        Row: {
          code: string
          created_at: string
          credit_hours: number
          dept_slug: string | null
          id: string
          name: string
          sort_order: number
          updated_at: string
          year_index: number | null
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          credit_hours?: number
          dept_slug?: string | null
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
          year_index?: number | null
        }
        Update: {
          code?: string
          created_at?: string
          credit_hours?: number
          dept_slug?: string | null
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
          year_index?: number | null
        }
        Relationships: []
      }
      course_registration_settings: {
        Row: {
          allow_changes: boolean
          closes_at: string | null
          id: boolean
          is_open: boolean
          note: string
          opens_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_changes?: boolean
          closes_at?: string | null
          id?: boolean
          is_open?: boolean
          note?: string
          opens_at?: string | null
          updated_at?: string
        }
        Update: {
          allow_changes?: boolean
          closes_at?: string | null
          id?: boolean
          is_open?: boolean
          note?: string
          opens_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      course_registrations: {
        Row: {
          course_ids: string[]
          created_at: string
          edit_unlocked: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_ids?: string[]
          created_at?: string
          edit_unlocked?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          course_ids?: string[]
          created_at?: string
          edit_unlocked?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      gallery_images: {
        Row: {
          caption: string
          category: string
          created_at: string
          id: string
          image_path: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          caption?: string
          category?: string
          created_at?: string
          id?: string
          image_path: string
          sort_order?: number
        }
        Update: {
          caption?: string
          category?: string
          created_at?: string
          id?: string
          image_path?: string
          sort_order?: number
        }
        Relationships: []
      }
      library_items: {
        Row: {
          created_at: string
          dept: string
          file_name: string | null
          file_path: string | null
          format: string
          id: string
          item_type: string
          study_year: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dept: string
          file_name?: string | null
          file_path?: string | null
          format?: string
          id?: string
          item_type?: string
          study_year: string
          title: string
        }
        Update: {
          created_at?: string
          dept?: string
          file_name?: string | null
          file_path?: string | null
          format?: string
          id?: string
          item_type?: string
          study_year?: string
          title?: string
        }
        Relationships: []
      }
      news_items: {
        Row: {
          body: string
          created_at: string
          id: string
          image_path: string | null
          published: boolean
          published_on: string
          tag: string
          title: string
          urgent: boolean
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          published?: boolean
          published_on?: string
          tag?: string
          title: string
          urgent?: boolean
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_path?: string | null
          published?: boolean
          published_on?: string
          tag?: string
          title?: string
          urgent?: boolean
        }
        Relationships: []
      }
      page_views: {
        Row: {
          created_at: string
          id: number
          path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          path: string
        }
        Update: {
          created_at?: string
          id?: never
          path?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          department: string | null
          email: string | null
          full_name: string
          id: string
          student_code: string | null
          study_year: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name?: string
          id: string
          student_code?: string | null
          study_year?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string | null
          full_name?: string
          id?: string
          student_code?: string | null
          study_year?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      schedule_files: {
        Row: {
          dept_slug: string
          file_name: string
          file_path: string
          id: string
          kind: string
          notes: string
          published: boolean
          updated_at: string
          year_index: number
        }
        ComputedFields: never
        Insert: {
          dept_slug: string
          file_name?: string
          file_path: string
          id?: string
          kind: string
          notes?: string
          published?: boolean
          updated_at?: string
          year_index: number
        }
        Update: {
          dept_slug?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          notes?: string
          published?: boolean
          updated_at?: string
          year_index?: number
        }
        Relationships: []
      }
      schedule_lectures: {
        Row: {
          created_at: string
          day_of_week: number
          dept_slug: string
          end_time: string
          id: string
          instructor_name: string
          lecture_type: string
          location: string
          room: string
          start_time: string
          subject_name: string
          updated_at: string
          year_index: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week: number
          dept_slug: string
          end_time: string
          id?: string
          instructor_name?: string
          lecture_type: string
          location?: string
          room?: string
          start_time: string
          subject_name: string
          updated_at?: string
          year_index: number
        }
        Update: {
          created_at?: string
          day_of_week?: number
          dept_slug?: string
          end_time?: string
          id?: string
          instructor_name?: string
          lecture_type?: string
          location?: string
          room?: string
          start_time?: string
          subject_name?: string
          updated_at?: string
          year_index?: number
        }
        Relationships: []
      }
      sign_videos: {
        Row: {
          created_at: string
          description: string
          file_name: string | null
          key: string
          label: string
          lesson: string
          page: string
          thumbnail_path: string | null
          updated_at: string
          video_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          file_name?: string | null
          key: string
          label?: string
          lesson?: string
          page?: string
          thumbnail_path?: string | null
          updated_at?: string
          video_path?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          file_name?: string | null
          key?: string
          label?: string
          lesson?: string
          page?: string
          thumbnail_path?: string | null
          updated_at?: string
          video_path?: string | null
        }
        Relationships: []
      }
      site_content: {
        Row: {
          key: string
          kind: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          kind?: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          kind?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
