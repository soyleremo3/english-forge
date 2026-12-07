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
      ai_usage: {
        Row: {
          created_at: string
          day: string
          error_message: string | null
          feature: string
          id: number
          model: string | null
          ok: boolean
          reason: string | null
          status_code: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          error_message?: string | null
          feature: string
          id?: never
          model?: string | null
          ok: boolean
          reason?: string | null
          status_code?: number | null
          user_id?: string
        }
        Update: {
          created_at?: string
          day?: string
          error_message?: string | null
          feature?: string
          id?: never
          model?: string | null
          ok?: boolean
          reason?: string | null
          status_code?: number | null
          user_id?: string
        }
        Relationships: []
      }
      ap_answers: {
        Row: {
          attempt_id: number
          chosen: number
          correct: boolean
          created_at: string
          id: number
          question_id: string
          subject: string
          unit: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: number
          chosen: number
          correct: boolean
          created_at?: string
          id?: never
          question_id: string
          subject: string
          unit: number
          user_id?: string
        }
        Update: {
          attempt_id?: number
          chosen?: number
          correct?: boolean
          created_at?: string
          id?: never
          question_id?: string
          subject?: string
          unit?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ap_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "ap_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      ap_attempts: {
        Row: {
          correct: number
          finished_at: string | null
          id: number
          mode: string
          question_ids: string[]
          started_at: string
          subject: string
          topic: string | null
          total: number
          unit: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct?: number
          finished_at?: string | null
          id?: never
          mode: string
          question_ids: string[]
          started_at?: string
          subject: string
          topic?: string | null
          total: number
          unit?: number | null
          user_id?: string
        }
        Update: {
          correct?: number
          finished_at?: string | null
          id?: never
          mode?: string
          question_ids?: string[]
          started_at?: string
          subject?: string
          topic?: string | null
          total?: number
          unit?: number | null
          user_id?: string
        }
        Relationships: []
      }
      ap_card_states: {
        Row: {
          card_id: string
          created_at: string
          difficulty: number
          due: string
          elapsed_days: number
          id: number
          introduced_on: string
          lapses: number
          last_review: string | null
          learning_steps: number
          reps: number
          scheduled_days: number
          stability: number
          state: number
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          difficulty?: number
          due: string
          elapsed_days?: number
          id?: never
          introduced_on: string
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          subject: string
          user_id?: string
        }
        Update: {
          card_id?: string
          created_at?: string
          difficulty?: number
          due?: string
          elapsed_days?: number
          id?: never
          introduced_on?: string
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      badges: {
        Row: {
          badge_key: string
          earned_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_key: string
          earned_at?: string
          user_id?: string
        }
        Update: {
          badge_key?: string
          earned_at?: string
          user_id?: string
        }
        Relationships: []
      }
      books: {
        Row: {
          author: string | null
          coverage: number | null
          coverage_at: string | null
          created_at: string
          finished_at: string | null
          format: string
          gutenberg_id: number | null
          id: string
          local_only: boolean
          minutes_read: number
          progress: NonNullable<Json>
          size_bytes: number
          source: string
          storage_path: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          coverage?: number | null
          coverage_at?: string | null
          created_at?: string
          finished_at?: string | null
          format: string
          gutenberg_id?: number | null
          id?: string
          local_only?: boolean
          minutes_read?: number
          progress?: NonNullable<Json>
          size_bytes?: number
          source?: string
          storage_path?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          author?: string | null
          coverage?: number | null
          coverage_at?: string | null
          created_at?: string
          finished_at?: string | null
          format?: string
          gutenberg_id?: number | null
          id?: string
          local_only?: boolean
          minutes_read?: number
          progress?: NonNullable<Json>
          size_bytes?: number
          source?: string
          storage_path?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      de_answers: {
        Row: {
          answer: string
          attempt_id: number
          created_at: string
          expected: string
          id: number
          item_id: string
          kind: string
          prompt: string
          result: string
          user_id: string
          word_id: number | null
        }
        ComputedFields: never
        Insert: {
          answer: string
          attempt_id: number
          created_at?: string
          expected: string
          id?: never
          item_id: string
          kind: string
          prompt: string
          result: string
          user_id?: string
          word_id?: number | null
        }
        Update: {
          answer?: string
          attempt_id?: number
          created_at?: string
          expected?: string
          id?: never
          item_id?: string
          kind?: string
          prompt?: string
          result?: string
          user_id?: string
          word_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "de_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "de_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "de_answers_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      de_attempts: {
        Row: {
          correct: number
          extra: boolean
          finished_at: string | null
          id: number
          kind: string
          lesson_id: string | null
          started_at: string
          study_date: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          correct?: number
          extra?: boolean
          finished_at?: string | null
          id?: never
          kind: string
          lesson_id?: string | null
          started_at?: string
          study_date: string
          total: number
          user_id?: string
        }
        Update: {
          correct?: number
          extra?: boolean
          finished_at?: string | null
          id?: never
          kind?: string
          lesson_id?: string | null
          started_at?: string
          study_date?: string
          total?: number
          user_id?: string
        }
        Relationships: []
      }
      de_lesson_progress: {
        Row: {
          best_score: number
          completed_at: string | null
          lesson_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          best_score?: number
          completed_at?: string | null
          lesson_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          best_score?: number
          completed_at?: string | null
          lesson_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      error_log: {
        Row: {
          category: string
          corrected: string
          example: string | null
          example_corrected: string | null
          first_seen: string
          id: number
          last_seen: string
          norm_key: string | null
          original: string
          rule_tr: string
          source: string
          times_seen: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          corrected: string
          example?: string | null
          example_corrected?: string | null
          first_seen?: string
          id?: never
          last_seen?: string
          norm_key?: never
          original: string
          rule_tr?: string
          source: string
          times_seen?: number
          user_id?: string
        }
        Update: {
          category?: string
          corrected?: string
          example?: string | null
          example_corrected?: string | null
          first_seen?: string
          id?: never
          last_seen?: string
          norm_key?: never
          original?: string
          rule_tr?: string
          source?: string
          times_seen?: number
          user_id?: string
        }
        Relationships: []
      }
      ielts_attempts: {
        Row: {
          audio_path: string | null
          band_estimate: number | null
          bands: Json | null
          created_at: string
          duration_seconds: number
          feedback: Json | null
          id: string
          kind: string
          overtime_seconds: number
          prompt: NonNullable<Json>
          response: string
          sent_to_ai: boolean
          study_date: string
          time_limit_seconds: number
          updated_at: string
          user_id: string
          word_count: number
        }
        ComputedFields: never
        Insert: {
          audio_path?: string | null
          band_estimate?: number | null
          bands?: Json | null
          created_at?: string
          duration_seconds?: number
          feedback?: Json | null
          id?: string
          kind: string
          overtime_seconds?: number
          prompt: NonNullable<Json>
          response?: string
          sent_to_ai?: boolean
          study_date: string
          time_limit_seconds?: number
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Update: {
          audio_path?: string | null
          band_estimate?: number | null
          bands?: Json | null
          created_at?: string
          duration_seconds?: number
          feedback?: Json | null
          id?: string
          kind?: string
          overtime_seconds?: number
          prompt?: NonNullable<Json>
          response?: string
          sent_to_ai?: boolean
          study_date?: string
          time_limit_seconds?: number
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          ai_feedback: Json | null
          body: string
          created_at: string
          entry_date: string
          id: number
          sent_to_ai: boolean
          title: string
          updated_at: string
          user_id: string
          word_count: number
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: Json | null
          body: string
          created_at?: string
          entry_date: string
          id?: never
          sent_to_ai?: boolean
          title?: string
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Update: {
          ai_feedback?: Json | null
          body?: string
          created_at?: string
          entry_date?: string
          id?: never
          sent_to_ai?: boolean
          title?: string
          updated_at?: string
          user_id?: string
          word_count?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          de_placement_completed_at: string | null
          de_placement_page: number | null
          de_weekly_decision_week: string | null
          freezes_available: number
          placement_completed_at: string | null
          placement_done_at: string | null
          placement_page: number | null
          quick_check_snooze_until: string | null
          settings: NonNullable<Json>
          user_id: string
          weekly_decision_week: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          de_placement_completed_at?: string | null
          de_placement_page?: number | null
          de_weekly_decision_week?: string | null
          freezes_available?: number
          placement_completed_at?: string | null
          placement_done_at?: string | null
          placement_page?: number | null
          quick_check_snooze_until?: string | null
          settings?: NonNullable<Json>
          user_id: string
          weekly_decision_week?: string | null
        }
        Update: {
          created_at?: string
          de_placement_completed_at?: string | null
          de_placement_page?: number | null
          de_weekly_decision_week?: string | null
          freezes_available?: number
          placement_completed_at?: string | null
          placement_done_at?: string | null
          placement_page?: number | null
          quick_check_snooze_until?: string | null
          settings?: NonNullable<Json>
          user_id?: string
          weekly_decision_week?: string | null
        }
        Relationships: []
      }
      quiz_attempts: {
        Row: {
          created_at: string
          id: number
          items: NonNullable<Json>
          kind: string
          lang: string
          score: number | null
          study_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          items?: NonNullable<Json>
          kind: string
          lang?: string
          score?: number | null
          study_date: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: never
          items?: NonNullable<Json>
          kind?: string
          lang?: string
          score?: number | null
          study_date?: string
          user_id?: string
        }
        Relationships: []
      }
      reading_sessions: {
        Row: {
          book_id: string
          id: number
          minutes: number
          study_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          book_id: string
          id?: never
          minutes?: number
          study_date: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          book_id?: string
          id?: never
          minutes?: number
          study_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_sessions_book_id_user_id_fkey"
            columns: ["book_id", "user_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      review_logs: {
        Row: {
          ai_checked: boolean
          answer: string | null
          created_at: string
          direction: string | null
          id: number
          kind: string
          rating: number | null
          result: string | null
          user_id: string
          user_word_id: number
        }
        ComputedFields: never
        Insert: {
          ai_checked?: boolean
          answer?: string | null
          created_at?: string
          direction?: string | null
          id?: never
          kind: string
          rating?: number | null
          result?: string | null
          user_id?: string
          user_word_id: number
        }
        Update: {
          ai_checked?: boolean
          answer?: string | null
          created_at?: string
          direction?: string | null
          id?: never
          kind?: string
          rating?: number | null
          result?: string | null
          user_id?: string
          user_word_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "review_logs_user_word_id_fkey"
            columns: ["user_word_id"]
            isOneToOne: false
            referencedRelation: "user_words"
            referencedColumns: ["id"]
          },
        ]
      }
      sentences: {
        Row: {
          ai_feedback: Json | null
          corrected: string | null
          created_at: string
          id: number
          ok: boolean | null
          text: string
          user_id: string
          word_id: number | null
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: Json | null
          corrected?: string | null
          created_at?: string
          id?: never
          ok?: boolean | null
          text: string
          user_id?: string
          word_id?: number | null
        }
        Update: {
          ai_feedback?: Json | null
          corrected?: string | null
          created_at?: string
          id?: never
          ok?: boolean | null
          text?: string
          user_id?: string
          word_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sentences_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      study_days: {
        Row: {
          completed_at: string | null
          daily_test_score: number | null
          frozen: boolean
          minutes: number
          study_date: string
          tasks: NonNullable<Json>
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          daily_test_score?: number | null
          frozen?: boolean
          minutes?: number
          study_date: string
          tasks?: NonNullable<Json>
          user_id?: string
          xp?: number
        }
        Update: {
          completed_at?: string | null
          daily_test_score?: number | null
          frozen?: boolean
          minutes?: number
          study_date?: string
          tasks?: NonNullable<Json>
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      user_words: {
        Row: {
          accepted_answers_en: string[]
          accepted_answers_tr: string[]
          created_at: string
          custom_tr: string[] | null
          difficulty: number
          due: string | null
          elapsed_days: number
          id: number
          introduced_on: string | null
          known_at: string | null
          known_reason: string | null
          lang: string
          lapses: number
          last_review: string | null
          learning_steps: number
          notes: string | null
          prioritized_at: string | null
          reps: number
          scheduled_days: number
          stability: number
          state: number
          status: string
          status_before_known: string | null
          user_id: string
          word_id: number
        }
        ComputedFields: never
        Insert: {
          accepted_answers_en?: string[]
          accepted_answers_tr?: string[]
          created_at?: string
          custom_tr?: string[] | null
          difficulty?: number
          due?: string | null
          elapsed_days?: number
          id?: never
          introduced_on?: string | null
          known_at?: string | null
          known_reason?: string | null
          lang?: string
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          notes?: string | null
          prioritized_at?: string | null
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          status?: string
          status_before_known?: string | null
          user_id?: string
          word_id: number
        }
        Update: {
          accepted_answers_en?: string[]
          accepted_answers_tr?: string[]
          created_at?: string
          custom_tr?: string[] | null
          difficulty?: number
          due?: string | null
          elapsed_days?: number
          id?: never
          introduced_on?: string | null
          known_at?: string | null
          known_reason?: string | null
          lang?: string
          lapses?: number
          last_review?: string | null
          learning_steps?: number
          notes?: string | null
          prioritized_at?: string | null
          reps?: number
          scheduled_days?: number
          stability?: number
          state?: number
          status?: string
          status_before_known?: string | null
          user_id?: string
          word_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_words_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      video_topics: {
        Row: {
          created_at: string
          origin: string
          study_date: string
          topics: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          origin: string
          study_date: string
          topics: NonNullable<Json>
          user_id?: string
        }
        Update: {
          created_at?: string
          origin?: string
          study_date?: string
          topics?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      videos: {
        Row: {
          ai_feedback: Json | null
          catalog_key: string | null
          created_at: string
          id: string
          kind: string
          level: string | null
          list_id: string | null
          source: string
          summary: string | null
          tags: string[]
          title: string
          updated_at: string
          url: string
          user_id: string
          watched_at: string | null
          youtube_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_feedback?: Json | null
          catalog_key?: string | null
          created_at?: string
          id?: string
          kind: string
          level?: string | null
          list_id?: string | null
          source: string
          summary?: string | null
          tags?: string[]
          title: string
          updated_at?: string
          url: string
          user_id?: string
          watched_at?: string | null
          youtube_id?: string | null
        }
        Update: {
          ai_feedback?: Json | null
          catalog_key?: string | null
          created_at?: string
          id?: string
          kind?: string
          level?: string | null
          list_id?: string | null
          source?: string
          summary?: string | null
          tags?: string[]
          title?: string
          updated_at?: string
          url?: string
          user_id?: string
          watched_at?: string | null
          youtube_id?: string | null
        }
        Relationships: []
      }
      word_lookups: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          lang: string
          lemma: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          lang?: string
          lemma: string
          user_id?: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          lang?: string
          lemma?: string
          user_id?: string
        }
        Relationships: []
      }
      words: {
        Row: {
          cefr: string | null
          created_at: string
          created_by: string | null
          de: Json | null
          en_alternatives: string[]
          en_definition: string | null
          example_en: string | null
          example_tr: string | null
          id: number
          is_function_word: boolean
          lang: string
          lemma: string
          pos: string | null
          rank: number | null
          source: string
          tr_meanings: string[]
        }
        ComputedFields: never
        Insert: {
          cefr?: string | null
          created_at?: string
          created_by?: string | null
          de?: Json | null
          en_alternatives?: string[]
          en_definition?: string | null
          example_en?: string | null
          example_tr?: string | null
          id?: never
          is_function_word?: boolean
          lang?: string
          lemma: string
          pos?: string | null
          rank?: number | null
          source: string
          tr_meanings?: string[]
        }
        Update: {
          cefr?: string | null
          created_at?: string
          created_by?: string | null
          de?: Json | null
          en_alternatives?: string[]
          en_definition?: string | null
          example_en?: string | null
          example_tr?: string | null
          id?: never
          is_function_word?: boolean
          lang?: string
          lemma?: string
          pos?: string | null
          rank?: number | null
          source?: string
          tr_meanings?: string[]
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_reading_minute: {
        Args: { p_book_id: string; p_date: string; p_now: string }
        Returns: {
          added: boolean
          book_minutes: number
          minutes_today: number
        }[]
      }
      log_errors: {
        Args: { p_items: Json; p_now: string; p_source: string }
        Returns: number
      }
      next_fresh_words: {
        Args: { p_lang?: string; p_limit: number }
        Returns: {
          cefr: string | null
          created_at: string
          created_by: string | null
          de: Json | null
          en_alternatives: string[]
          en_definition: string | null
          example_en: string | null
          example_tr: string | null
          id: number
          is_function_word: boolean
          lang: string
          lemma: string
          pos: string | null
          rank: number | null
          source: string
          tr_meanings: string[]
        }[]
        SetofOptions: {
          from: "*"
          to: "words"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      search_words: {
        Args: {
          p_added_since?: string
          p_cefr?: string
          p_lang?: string
          p_limit?: number
          p_offset?: number
          p_q?: string
          p_sort?: string
          p_source?: string
          p_status?: string
        }
        Returns: {
          cefr: string
          custom_tr: string[]
          de: Json
          difficulty: number
          due: string
          example_en: string
          example_tr: string
          id: number
          introduced_on: string
          lang: string
          last_review: string
          lemma: string
          pos: string
          rank: number
          reps: number
          scheduled_days: number
          source: string
          stability: number
          status: string
          total_count: number
          tr_meanings: string[]
          user_word_id: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
