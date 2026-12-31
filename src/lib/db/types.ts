
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "album_agreements": {
                  Row: {
                    "album_id": number,"at": string,"by_person": string | null,"id": number,"photos": number
                  }
                  ComputedFields: never
                  Insert: {
                    "album_id": number,"at"?: string,"by_person"?: string | null,"id"?: never,"photos": number
                  }
                  Update: {
                    "album_id"?: number,"at"?: string,"by_person"?: string | null,"id"?: never,"photos"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "album_agreements_album_id_fkey"
      columns: ["album_id"]
isOneToOne: false
      referencedRelation: "albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "album_agreements_by_person_fkey"
      columns: ["by_person"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"albums": {
                  Row: {
                    "agreed": boolean,"deleted_at": string | null,"event_id": number | null,"held_on": string,"id": number,"slug": string,"state": string,"summary": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed"?: boolean,"deleted_at"?: string | null,"event_id"?: number | null,"held_on": string,"id"?: never,"slug": string,"state"?: string,"summary"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "agreed"?: boolean,"deleted_at"?: string | null,"event_id"?: number | null,"held_on"?: string,"id"?: never,"slug"?: string,"state"?: string,"summary"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "albums_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_batches": {
                  Row: {
                    "accepted_version": number | null,"created_at": string,"created_by": string | null,"event_date": string,"event_id": number | null,"event_title": string,"id": number,"id_prefix": string,"kind": string,"label": string,"last_add": string | null,"last_added": number | null,"length": string,"message": string,"project_url": string | null,"send_when_made": boolean,"sentence": string,"signature_ids": (number)[],"starts_on": string | null,"state": string,"subject": string,"template": string,"tested_version": number | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_version"?: number | null,"created_at"?: string,"created_by"?: string | null,"event_date": string,"event_id"?: number | null,"event_title": string,"id"?: never,"id_prefix": string,"kind"?: string,"label"?: string,"last_add"?: string | null,"last_added"?: number | null,"length"?: string,"message"?: string,"project_url"?: string | null,"send_when_made"?: boolean,"sentence"?: string,"signature_ids"?: (number)[],"starts_on"?: string | null,"state"?: string,"subject"?: string,"template": string,"tested_version"?: number | null,"version"?: number
                  }
                  Update: {
                    "accepted_version"?: number | null,"created_at"?: string,"created_by"?: string | null,"event_date"?: string,"event_id"?: number | null,"event_title"?: string,"id"?: never,"id_prefix"?: string,"kind"?: string,"label"?: string,"last_add"?: string | null,"last_added"?: number | null,"length"?: string,"message"?: string,"project_url"?: string | null,"send_when_made"?: boolean,"sentence"?: string,"signature_ids"?: (number)[],"starts_on"?: string | null,"state"?: string,"subject"?: string,"template"?: string,"tested_version"?: number | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_batches_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_test_addresses": {
                  Row: {
                    "created_at": string,"email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string
                  }
                  Relationships: [
                    
                  ]
                },"certificates": {
                  Row: {
                    "batch_id": number,"cancelled_at": string | null,"created_at": string,"delivery": string | null,"delivery_at": string | null,"delivery_version": number | null,"email": string | null,"event_date": string,"event_title": string,"file_path": string | null,"full_tries": number,"id": number,"link_version": number,"person_name": string,"public_id": string,"registration_id": number | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": number,"cancelled_at"?: string | null,"created_at"?: string,"delivery"?: string | null,"delivery_at"?: string | null,"delivery_version"?: number | null,"email"?: string | null,"event_date": string,"event_title": string,"file_path"?: string | null,"full_tries"?: number,"id"?: never,"link_version"?: number,"person_name": string,"public_id": string,"registration_id"?: number | null,"state"?: string
                  }
                  Update: {
                    "batch_id"?: number,"cancelled_at"?: string | null,"created_at"?: string,"delivery"?: string | null,"delivery_at"?: string | null,"delivery_version"?: number | null,"email"?: string | null,"event_date"?: string,"event_title"?: string,"file_path"?: string | null,"full_tries"?: number,"id"?: never,"link_version"?: number,"person_name"?: string,"public_id"?: string,"registration_id"?: number | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "certificate_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: false
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_hints": {
                  Row: {
                    "body": string,"challenge_id": number,"id": number,"shown_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"challenge_id": number,"id"?: never,"shown_at": string
                  }
                  Update: {
                    "body"?: string,"challenge_id"?: number,"id"?: never,"shown_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_hints_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "blocks": NonNullable<Json>,"category": string,"closes_at": string,"deleted_at": string | null,"event_id": number,"id": number,"opens_at": string,"points": number,"slug": string,"state": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocks"?: NonNullable<Json>,"category": string,"closes_at": string,"deleted_at"?: string | null,"event_id": number,"id"?: never,"opens_at": string,"points": number,"slug": string,"state"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "blocks"?: NonNullable<Json>,"category"?: string,"closes_at"?: string,"deleted_at"?: string | null,"event_id"?: number,"id"?: never,"opens_at"?: string,"points"?: number,"slug"?: string,"state"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenges_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"check_ins": {
                  Row: {
                    "checked_by": string | null,"received_at": string,"registration_id": number,"scan_id": string,"scanned_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_by"?: string | null,"received_at"?: string,"registration_id": number,"scan_id": string,"scanned_at": string
                  }
                  Update: {
                    "checked_by"?: string | null,"received_at"?: string,"registration_id"?: number,"scan_id"?: string,"scanned_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_ins_registration_id_fkey"
      columns: ["registration_id"]
isOneToOne: true
      referencedRelation: "registrations"
      referencedColumns: ["id"]
    }
                  ]
                },"club_years": {
                  Row: {
                    "id": number,"slug": string,"state": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"slug": string,"state"?: string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "id"?: never,"slug"?: string,"state"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"commits": {
                  Row: {
                    "files": number,"id": number,"message": string,"received_at": string,"repository_id": number,"sha": string
                  }
                  ComputedFields: never
                  Insert: {
                    "files"?: number,"id"?: never,"message"?: string,"received_at"?: string,"repository_id": number,"sha": string
                  }
                  Update: {
                    "files"?: number,"id"?: never,"message"?: string,"received_at"?: string,"repository_id"?: number,"sha"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "commits_repository_id_fkey"
      columns: ["repository_id"]
isOneToOne: false
      referencedRelation: "repositories"
      referencedColumns: ["id"]
    }
                  ]
                },"event_letters": {
                  Row: {
                    "audience": string,"body": string,"created_at": string,"created_by": string | null,"event_id": number,"id": number,"people": number,"request_id": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience": string,"body": string,"created_at"?: string,"created_by"?: string | null,"event_id": number,"id"?: never,"people"?: number,"request_id": string,"subject": string
                  }
                  Update: {
                    "audience"?: string,"body"?: string,"created_at"?: string,"created_by"?: string | null,"event_id"?: number,"id"?: never,"people"?: number,"request_id"?: string,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_letters_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_schedule": {
                  Row: {
                    "details": string,"event_id": number,"id": number,"is_break": boolean,"starts_at": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "details"?: string,"event_id": number,"id"?: never,"is_break"?: boolean,"starts_at": string,"title": string
                  }
                  Update: {
                    "details"?: string,"event_id"?: number,"id"?: never,"is_break"?: boolean,"starts_at"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_schedule_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_seats": {
                  Row: {
                    "counted_at": string | null,"event_id": number,"google_count": number | null,"taken": number
                  }
                  ComputedFields: never
                  Insert: {
                    "counted_at"?: string | null,"event_id": number,"google_count"?: number | null,"taken"?: number
                  }
                  Update: {
                    "counted_at"?: string | null,"event_id"?: number,"google_count"?: number | null,"taken"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_seats_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_told": {
                  Row: {
                    "before_ends_at": string | null,"before_place": string | null,"before_starts_at": string | null,"ends_at": string,"event_id": number,"place": string,"round": number,"starts_at": string,"told_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "before_ends_at"?: string | null,"before_place"?: string | null,"before_starts_at"?: string | null,"ends_at": string,"event_id": number,"place": string,"round"?: number,"starts_at": string,"told_at"?: string
                  }
                  Update: {
                    "before_ends_at"?: string | null,"before_place"?: string | null,"before_starts_at"?: string | null,"ends_at"?: string,"event_id"?: number,"place"?: string,"round"?: number,"starts_at"?: string,"told_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_told_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "blocks": NonNullable<Json>,"cancel_reason": string | null,"cancelled_at": string | null,"closed_by_hand": boolean,"closes_at": string | null,"cover_id": number | null,"cover_key": string | null,"created_at": string,"deleted_at": string | null,"ends_at": string,"google_form_url": string | null,"id": number,"kind": string,"opens_at": string | null,"place": string,"registration": string,"search": unknown,"seat_limit": number | null,"slug": string,"starts_at": string,"state": string,"summary": string,"title": string,"updated_at": string,"version": number,"waiting_list": boolean,"held_until": string | null
          }
                  ComputedFields: "held_until"
                  Insert: {
                    "blocks"?: NonNullable<Json>,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"closed_by_hand"?: boolean,"closes_at"?: string | null,"cover_id"?: number | null,"cover_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ends_at": string,"google_form_url"?: string | null,"id"?: never,"kind": string,"opens_at"?: string | null,"place"?: string,"registration"?: string,"search"?: never,"seat_limit"?: number | null,"slug": string,"starts_at": string,"state"?: string,"summary"?: string,"title": string,"updated_at"?: string,"version"?: number,"waiting_list"?: boolean
                  }
                  Update: {
                    "blocks"?: NonNullable<Json>,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"closed_by_hand"?: boolean,"closes_at"?: string | null,"cover_id"?: number | null,"cover_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"ends_at"?: string,"google_form_url"?: string | null,"id"?: never,"kind"?: string,"opens_at"?: string | null,"place"?: string,"registration"?: string,"search"?: never,"seat_limit"?: number | null,"slug"?: string,"starts_at"?: string,"state"?: string,"summary"?: string,"title"?: string,"updated_at"?: string,"version"?: number,"waiting_list"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_cover_id_fkey"
      columns: ["cover_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"feedback": {
                  Row: {
                    "better": string,"event_id": number,"id": string,"liked": string,"mood": number,"shown": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "better"?: string,"event_id": number,"id"?: string,"liked"?: string,"mood": number,"shown"?: boolean
                  }
                  Update: {
                    "better"?: string,"event_id"?: number,"id"?: string,"liked"?: string,"mood"?: number,"shown"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"festival_events": {
                  Row: {
                    "arena": string,"event_id": number,"festival_id": number | null,"scoring": string,"team_size": number
                  }
                  ComputedFields: never
                  Insert: {
                    "arena": string,"event_id": number,"festival_id"?: number | null,"scoring"?: string,"team_size"?: number
                  }
                  Update: {
                    "arena"?: string,"event_id"?: number,"festival_id"?: number | null,"scoring"?: string,"team_size"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "festival_events_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "festival_events_festival_id_fkey"
      columns: ["festival_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"home_photos": {
                  Row: { "media_id": number,"place": number }
                  ComputedFields: never
                  Insert: { "media_id": number,"place": number }
                  Update: { "media_id"?: number,"place"?: number }
                  Relationships: [
                    {
      foreignKeyName: "home_photos_media_id_fkey"
      columns: ["media_id"]
isOneToOne: true
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"dristi_next": {
                  Row: {
                    "edition": string,"id": number,"line": string,"shown": boolean,"updated_at": string,"version": number,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "edition"?: string,"id"?: number,"line"?: string,"shown"?: boolean,"updated_at"?: string,"version"?: number,"words"?: string
                  }
                  Update: {
                    "edition"?: string,"id"?: number,"line"?: string,"shown"?: boolean,"updated_at"?: string,"version"?: number,"words"?: string
                  }
                  Relationships: [
                    
                  ]
                },"festival_settings": {
                  Row: {
                    "after_words": string,"countdown_on": boolean,"countdown_to": string | null,"countdown_words": string,"details_shown": boolean,"edition": string,"festival_id": number,"opened_at": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "after_words"?: string,"countdown_on"?: boolean,"countdown_to"?: string | null,"countdown_words"?: string,"details_shown"?: boolean,"edition": string,"festival_id": number,"opened_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "after_words"?: string,"countdown_on"?: boolean,"countdown_to"?: string | null,"countdown_words"?: string,"details_shown"?: boolean,"edition"?: string,"festival_id"?: number,"opened_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "festival_settings_festival_id_fkey"
      columns: ["festival_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"home_strip": {
                  Row: {
                    "button_label": string | null,"empty_text": string,"ends_at": string | null,"id": number,"label": string | null,"link": string | null,"message": string | null,"shown": boolean,"starts_at": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "button_label"?: string | null,"empty_text"?: string,"ends_at"?: string | null,"id"?: number,"label"?: string | null,"link"?: string | null,"message"?: string | null,"shown"?: boolean,"starts_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "button_label"?: string | null,"empty_text"?: string,"ends_at"?: string | null,"id"?: number,"label"?: string | null,"link"?: string | null,"message"?: string | null,"shown"?: boolean,"starts_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"home_strip_base": {
                  Row: {
                    "empty_text": string,"id": number,"shown": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "empty_text": string,"id"?: number,"shown": boolean
                  }
                  Update: {
                    "empty_text"?: string,"id"?: number,"shown"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"join_requests": {
                  Row: {
                    "created_at": string,"cv": string | null,"decided_at": string | null,"decided_by": string | null,"email": string,"id": number,"interests": (string)[],"message": string,"name": string,"phone": string | null,"reply": string | null,"semester": number | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"cv"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"email": string,"id"?: never,"interests"?: (string)[],"message"?: string,"name": string,"phone"?: string | null,"reply"?: string | null,"semester"?: number | null,"state"?: string
                  }
                  Update: {
                    "created_at"?: string,"cv"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"email"?: string,"id"?: never,"interests"?: (string)[],"message"?: string,"name"?: string,"phone"?: string | null,"reply"?: string | null,"semester"?: number | null,"state"?: string
                  }
                  Relationships: [
                    
                  ]
                },"join_waiting_list": {
                  Row: {
                    "created_at": string,"email": string,"public_id": string,"told_at": string | null,"turn_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"public_id"?: string,"told_at"?: string | null,"turn_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"public_id"?: string,"told_at"?: string | null,"turn_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"matches": {
                  Row: {
                    "event_id": number,"game": string,"id": number,"round": number,"score1": number | null,"score2": number | null,"slot": number,"starts_at": string | null,"state": string,"team1_id": number | null,"team2_id": number | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": number,"game": string,"id"?: never,"round": number,"score1"?: number | null,"score2"?: number | null,"slot": number,"starts_at"?: string | null,"state"?: string,"team1_id"?: number | null,"team2_id"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "event_id"?: number,"game"?: string,"id"?: never,"round"?: number,"score1"?: number | null,"score2"?: number | null,"slot"?: number,"starts_at"?: string | null,"state"?: string,"team1_id"?: number | null,"team2_id"?: number | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_team1_id_fkey"
      columns: ["team1_id"]
isOneToOne: false
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "matches_team1_id_fkey"
      columns: ["team1_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_team2_id_fkey"
      columns: ["team2_id"]
isOneToOne: false
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "matches_team2_id_fkey"
      columns: ["team2_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"media": {
                  Row: {
                    "alt": string,"bucket": string,"bytes": number | null,"created_at": string,"deleted_at": string | null,"hash": string | null,"height": number | null,"id": number,"owner": string,"path": string,"state": string,"store": string,"updated_at": string,"version": number,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"bucket": string,"bytes"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"hash"?: string | null,"height"?: number | null,"id"?: never,"owner"?: string,"path"?: string,"state"?: string,"store"?: string,"updated_at"?: string,"version"?: number,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string,"bucket"?: string,"bytes"?: number | null,"created_at"?: string,"deleted_at"?: string | null,"hash"?: string | null,"height"?: number | null,"id"?: never,"owner"?: string,"path"?: string,"state"?: string,"store"?: string,"updated_at"?: string,"version"?: number,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_owner_fkey"
      columns: ["owner"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "about": string,"assigned_to": string | null,"body": string,"created_at": string,"email": string,"id": number,"name": string,"reply": string | null,"request_id": string | null,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string,"assigned_to"?: string | null,"body": string,"created_at"?: string,"email": string,"id"?: never,"name": string,"reply"?: string | null,"request_id"?: string | null,"state"?: string
                  }
                  Update: {
                    "about"?: string,"assigned_to"?: string | null,"body"?: string,"created_at"?: string,"email"?: string,"id"?: never,"name"?: string,"reply"?: string | null,"request_id"?: string | null,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"notices": {
                  Row: {
                    "button_label": string | null,"deleted_at": string | null,"ends_at": string,"id": number,"link": string | null,"message": string,"request_id": string | null,"starts_at": string,"state": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "button_label"?: string | null,"deleted_at"?: string | null,"ends_at": string,"id"?: never,"link"?: string | null,"message": string,"request_id"?: string | null,"starts_at": string,"state"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "button_label"?: string | null,"deleted_at"?: string | null,"ends_at"?: string,"id"?: never,"link"?: string | null,"message"?: string,"request_id"?: string | null,"starts_at"?: string,"state"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pages": {
                  Row: {
                    "blocks": NonNullable<Json>,"deleted_at": string | null,"id": number,"in_menu": boolean,"search": unknown,"slug": string,"state": string,"theme": string,"title": string,"updated_at": string,"version": number,"words_changed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocks"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: never,"in_menu"?: boolean,"search"?: never,"slug": string,"state"?: string,"theme"?: string,"title": string,"updated_at"?: string,"version"?: number,"words_changed_at"?: string
                  }
                  Update: {
                    "blocks"?: NonNullable<Json>,"deleted_at"?: string | null,"id"?: never,"in_menu"?: boolean,"search"?: never,"slug"?: string,"state"?: string,"theme"?: string,"title"?: string,"updated_at"?: string,"version"?: number,"words_changed_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"people": {
                  Row: {
                    "clothes": string,"clothes_color": string,"extra": string,"face": string,"github_url": string | null,"glasses": string,"hair": string,"hair_color": string,"id": number,"lashes": boolean,"linkedin_url": string | null,"mascot": string,"name": string,"photo_id": number | null,"public_email": string | null,"quote": string | null,"request_id": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clothes"?: string,"clothes_color"?: string,"extra"?: string,"face"?: string,"github_url"?: string | null,"glasses"?: string,"hair"?: string,"hair_color"?: string,"id"?: never,"lashes"?: boolean,"linkedin_url"?: string | null,"mascot"?: string,"name": string,"photo_id"?: number | null,"public_email"?: string | null,"quote"?: string | null,"request_id"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "clothes"?: string,"clothes_color"?: string,"extra"?: string,"face"?: string,"github_url"?: string | null,"glasses"?: string,"hair"?: string,"hair_color"?: string,"id"?: never,"lashes"?: boolean,"linkedin_url"?: string | null,"mascot"?: string,"name"?: string,"photo_id"?: number | null,"public_email"?: string | null,"quote"?: string | null,"request_id"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "people_photo_id_fkey"
      columns: ["photo_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"person_photos": {
                  Row: {
                    "file": string,"has_cut": boolean,"id": number,"person_id": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "file": string,"has_cut": boolean,"id"?: number,"person_id": number,"updated_at"?: string
                  }
                  Update: {
                    "file"?: string,"has_cut"?: boolean,"id"?: number,"person_id"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "person_photos_person_id_fkey"
      columns: ["person_id"]
isOneToOne: true
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"photos": {
                  Row: {
                    "album_id": number,"id": number,"media_id": number,"sort_order": number,"waits": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "album_id": number,"id"?: never,"media_id": number,"sort_order"?: number,"waits"?: boolean
                  }
                  Update: {
                    "album_id"?: number,"id"?: never,"media_id"?: number,"sort_order"?: number,"waits"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "photos_album_id_fkey"
      columns: ["album_id"]
isOneToOne: false
      referencedRelation: "albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "photos_media_id_fkey"
      columns: ["media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"post_notes": {
                  Row: {
                    "better": string,"block": Json | null,"created_at": string,"done_at": string | null,"done_how": string | null,"id": number,"kind": string,"post_id": number,"reviewer": string | null,"reviewer_name": string,"sent_at": string | null,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "better"?: string,"block"?: Json | null,"created_at"?: string,"done_at"?: string | null,"done_how"?: string | null,"id"?: never,"kind": string,"post_id": number,"reviewer"?: string | null,"reviewer_name"?: string,"sent_at"?: string | null,"words": string
                  }
                  Update: {
                    "better"?: string,"block"?: Json | null,"created_at"?: string,"done_at"?: string | null,"done_how"?: string | null,"id"?: never,"kind"?: string,"post_id"?: number,"reviewer"?: string | null,"reviewer_name"?: string,"sent_at"?: string | null,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_notes_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_notes_reviewer_fkey"
      columns: ["reviewer"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"post_reviews": {
                  Row: {
                    "created_at": string,"id": number,"post_id": number,"reviewer": string | null,"reviewer_name": string,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"post_id": number,"reviewer"?: string | null,"reviewer_name"?: string,"words"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"post_id"?: number,"reviewer"?: string | null,"reviewer_name"?: string,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_reviews_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_reviews_reviewer_fkey"
      columns: ["reviewer"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "author": string,"author_name": string,"blocks": NonNullable<Json>,"by_community": boolean,"cover_id": number | null,"cover_key": string | null,"created_at": string,"deleted_at": string | null,"id": number,"kind": string,"level": string,"listed_at": string,"live_slug": string | null,"published_at": string | null,"reading_minutes": number,"search": unknown,"sent_at": string | null,"slug": string,"state": string,"summary": string,"theme": string,"title": string,"updated_at": string,"version": number,"words_changed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author"?: string,"author_name"?: string,"blocks"?: NonNullable<Json>,"by_community"?: boolean,"cover_id"?: number | null,"cover_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: never,"kind": string,"level"?: string,"listed_at"?: never,"live_slug"?: string | null,"published_at"?: string | null,"reading_minutes"?: number,"search"?: never,"sent_at"?: string | null,"slug": string,"state"?: string,"summary"?: string,"theme"?: string,"title": string,"updated_at"?: string,"version"?: number,"words_changed_at"?: string
                  }
                  Update: {
                    "author"?: string,"author_name"?: string,"blocks"?: NonNullable<Json>,"by_community"?: boolean,"cover_id"?: number | null,"cover_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: never,"kind"?: string,"level"?: string,"listed_at"?: never,"live_slug"?: string | null,"published_at"?: string | null,"reading_minutes"?: number,"search"?: never,"sent_at"?: string | null,"slug"?: string,"state"?: string,"summary"?: string,"theme"?: string,"title"?: string,"updated_at"?: string,"version"?: number,"words_changed_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_fkey"
      columns: ["author"]
isOneToOne: false
      referencedRelation: "staff_accounts"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "posts_cover_id_fkey"
      columns: ["cover_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"redirects": {
                  Row: {
                    "from_path": string,"id": number,"to_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "from_path": string,"id"?: never,"to_path": string
                  }
                  Update: {
                    "from_path"?: string,"id"?: never,"to_path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"registrations": {
                  Row: {
                    "answers": NonNullable<Json>,"cancelled_at": string | null,"created_at": string,"email": string,"event_id": number,"id": number,"link_version": number,"name": string,"public_id": string,"reminders": (string)[],"request_id": string,"state": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"cancelled_at"?: string | null,"created_at"?: string,"email": string,"event_id": number,"id"?: never,"link_version"?: number,"name": string,"public_id"?: string,"reminders"?: (string)[],"request_id": string,"state": string
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"cancelled_at"?: string | null,"created_at"?: string,"email"?: string,"event_id"?: number,"id"?: never,"link_version"?: number,"name"?: string,"public_id"?: string,"reminders"?: (string)[],"request_id"?: string,"state"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"repositories": {
                  Row: {
                    "connected_at": string,"full_name": string,"github_id": number | null,"id": number,"team_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "connected_at"?: string,"full_name": string,"github_id"?: number | null,"id"?: never,"team_id": number
                  }
                  Update: {
                    "connected_at"?: string,"full_name"?: string,"github_id"?: number | null,"id"?: never,"team_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "repositories_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "repositories_team_id_fkey"
      columns: ["team_id"]
isOneToOne: true
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"score_entries": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": number,"match_id": number | null,"points": number,"reason": string,"request_id": string,"reverses_id": number | null,"solve_id": number | null,"team_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"match_id"?: number | null,"points": number,"reason": string,"request_id": string,"reverses_id"?: number | null,"solve_id"?: number | null,"team_id": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: never,"match_id"?: number | null,"points"?: number,"reason"?: string,"request_id"?: string,"reverses_id"?: number | null,"solve_id"?: number | null,"team_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "score_entries_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "score_entries_reverses_id_fkey"
      columns: ["reverses_id"]
isOneToOne: true
      referencedRelation: "score_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "score_entries_solve_id_fkey"
      columns: ["solve_id"]
isOneToOne: true
      referencedRelation: "solves"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "score_entries_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "score_entries_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "ai_for": string,"answer_time": string,"certificates_on": boolean,"discord_url": string,"email_on": boolean,"facebook_url": string | null,"flags_on": boolean,"forms_on": boolean,"github_url": string | null,"id": number,"instagram_url": string | null,"joining_closed_text": string,"joining_closes_at": string | null,"joining_open": boolean,"joining_opens_at": string | null,"linkedin_url": string | null,"place": string,"registration_on": boolean,"social_name": string,"updated_at": string,"version": number,"youtube_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_for"?: string,"answer_time"?: string,"certificates_on"?: boolean,"discord_url"?: string,"email_on"?: boolean,"facebook_url"?: string | null,"flags_on"?: boolean,"forms_on"?: boolean,"github_url"?: string | null,"id"?: number,"instagram_url"?: string | null,"joining_closed_text"?: string,"joining_closes_at"?: string | null,"joining_open"?: boolean,"joining_opens_at"?: string | null,"linkedin_url"?: string | null,"place"?: string,"registration_on"?: boolean,"social_name"?: string,"updated_at"?: string,"version"?: number,"youtube_url"?: string | null
                  }
                  Update: {
                    "ai_for"?: string,"answer_time"?: string,"certificates_on"?: boolean,"discord_url"?: string,"email_on"?: boolean,"facebook_url"?: string | null,"flags_on"?: boolean,"forms_on"?: boolean,"github_url"?: string | null,"id"?: number,"instagram_url"?: string | null,"joining_closed_text"?: string,"joining_closes_at"?: string | null,"joining_open"?: boolean,"joining_opens_at"?: string | null,"linkedin_url"?: string | null,"place"?: string,"registration_on"?: boolean,"social_name"?: string,"updated_at"?: string,"version"?: number,"youtube_url"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"solves": {
                  Row: {
                    "challenge_id": number,"id": number,"solved_at": string,"team_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": number,"id"?: never,"solved_at"?: string,"team_id": number
                  }
                  Update: {
                    "challenge_id"?: number,"id"?: never,"solved_at"?: string,"team_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "solves_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solves_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "solves_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_accounts": {
                  Row: {
                    "asked_for": string | null,"created_at": string,"display_name": string,"had_role": boolean,"rights": (string)[],"role": string | null,"status": string,"status_since": string,"user_id": string,"writer_from": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asked_for"?: string | null,"created_at"?: string,"display_name"?: string,"had_role"?: boolean,"rights"?: (string)[],"role"?: string | null,"status"?: string,"status_since"?: string,"user_id": string,"writer_from"?: string | null
                  }
                  Update: {
                    "asked_for"?: string | null,"created_at"?: string,"display_name"?: string,"had_role"?: boolean,"rights"?: (string)[],"role"?: string | null,"status"?: string,"status_since"?: string,"user_id"?: string,"writer_from"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"team_look": {
                  Row: {
                    "background": boolean,"id": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "background"?: boolean,"id"?: number,"updated_at"?: string
                  }
                  Update: {
                    "background"?: boolean,"id"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"team_members": {
                  Row: {
                    "email": string | null,"id": number,"name": string,"team_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "email"?: string | null,"id"?: never,"name": string,"team_id": number
                  }
                  Update: {
                    "email"?: string | null,"id"?: never,"name"?: string,"team_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "scoreboard"
      referencedColumns: ["team_id"]
    },{
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "blocked": boolean,"created_at": string,"event_id": number,"id": number,"name": string,"people": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked"?: boolean,"created_at"?: string,"event_id": number,"id"?: never,"name": string,"people"?: number
                  }
                  Update: {
                    "blocked"?: boolean,"created_at"?: string,"event_id"?: number,"id"?: never,"name"?: string,"people"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"year_members": {
                  Row: {
                    "id": number,"person_id": number,"sort_order": number,"team_group": string,"title": string,"year_id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"person_id": number,"sort_order"?: number,"team_group": string,"title": string,"year_id": number
                  }
                  Update: {
                    "id"?: never,"person_id"?: number,"sort_order"?: number,"team_group"?: string,"title"?: string,"year_id"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "year_members_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "year_members_year_id_fkey"
      columns: ["year_id"]
isOneToOne: false
      referencedRelation: "club_years"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "scoreboard": {
                  Row: {
                    "event_id": number,"name": string,"people": number,"place": number | null,"points": number,"reached_at": string | null,"team_id": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "teams_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "ai_connect":
{ Args: { "p_actor": string,"p_challenge": string,"p_client": string,"p_code": string,"p_redirect": string,"p_resource": string,"p_rights": (string)[],"p_session": string }; Returns: undefined
                           },
"ai_connections":
{ Args: { "p_all"?: boolean }; Returns: {
              "client": string,"created_at": string,"id": string,"last_used_at": string,"name": string,"rights": (string)[]
            }[]
                           },
"ai_disconnect":
{ Args: { "p_id": string }; Returns: undefined
                           },
"ai_new_keys":
{ Args: { "p_access": string,"p_challenge"?: string,"p_client": string,"p_key": string,"p_next": string,"p_redirect"?: string,"p_resource": string }; Returns: boolean
                           },
"ai_ticket":
{ Args: { "p_access": string,"p_resource": string,"p_ticket": string,"p_tool": string }; Returns: {
              "client": string,"name": string,"rights": (string)[],"role": string,"user_id": string,"writer_from": string
            }[]
                           },
"ai_ticket_done":
{ Args: { "p_ticket": string }; Returns: undefined
                           },
"ai_event_numbers":
{ Args: { "p_events": (number)[] }; Returns: {
              "came": number | null,"challenge_drafts": number | null,"challenges": number | null,"event_id": number,"matches": number | null,"seats": number | null,"teams": number | null,"waiting": number | null
            }[]
                           },
"ai_certificate_numbers":
{ Args: { "p_before"?: number }; Returns: {
              "event_date": string,"event_id": number | null,"id": number,"people": number,"problems": number,"sent": number,"state": string,"title": string,"waiting": number
            }[]
                           },
"ai_needs_you":
{ Args: never; Returns: {
              "certificate_problems": number | null,"event_drafts": number | null,"new_join_requests": number | null,"new_messages": number | null,"own_drafts": number | null,"own_posts_sent_back": number | null,"posts_to_review": number | null
            }[]
                           },
"ai_use":
{ Args: { "p_access": string,"p_resource": string,"p_tool"?: string }; Returns: {
              "client": string,"connection": string,"name": string,"rights": (string)[],"role": string,"user_id": string
            }[]
                           },
"activity_list":
{ Args: { "p_actions"?: (string)[],"p_before"?: number,"p_limit"?: number,"p_search"?: string,"p_tables"?: (string)[] }; Returns: {
              "action": string,"actor": string,"actor_name": string,"at": string,"can_return": boolean,"details": Json,"fields": (string)[],"id": number,"row_id": string,"table_name": string,"title": string
            }[]
                           },
"album_create":
{ Args: { "p_event"?: number,"p_held_on": string,"p_slug": string,"p_title": string }; Returns: number
                           },
"album_restore":
{ Args: { "p_id": number }; Returns: undefined
                           },
"album_save":
{ Args: { "p_agreed": boolean,"p_held_on": string,"p_id": number,"p_photos": (number)[],"p_publish": boolean,"p_summary": string,"p_title": string,"p_version": number }; Returns: number
                           },
"album_trash":
{ Args: { "p_id": number }; Returns: undefined
                           },
"certificate_approve":
{ Args: { "p_actor": string,"p_batch": number,"p_hash": string,"p_send"?: boolean,"p_signature_ids": (number)[] }; Returns: string
                           },
"certificate_batch_hash":
{ Args: { "p_batch": number }; Returns: string
                           },
"certificate_by_hand":
{ Args: { "p_id": number,"p_version": number }; Returns: undefined
                           },
"certificate_cancel":
{ Args: { "p_id": number }; Returns: boolean
                           },
"certificate_check":
{ Args: { "p_public_id": string }; Returns: {
              "event_date": string,"event_slug": string,"event_title": string,"person_name": string,"public_id": string
            }[]
                           },
"certificate_download":
{ Args: { "p_actor": string,"p_batch": number,"p_id": number }; Returns: Json
                           },
"certificate_events_open":
{ Args: Record<PropertyKey, never>; Returns: {
              "came": number,"event_id": number,"starts_at": string,"title": string
            }[]
                           },
"certificate_file":
{ Args: { "p_link_version": number,"p_public_id": string }; Returns: string
                           },
"certificate_group_remove":
{ Args: { "p_batch": number }; Returns: undefined
                           },
"certificate_groups":
{ Args: { "p_event"?: number,"p_kind"?: string,"p_year"?: number }; Returns: {
              "event_date": string,"event_id": number,"event_kind": string,"event_slug": string,"event_title": string,"id": number,"kind": string,"label": string,"people": number,"problems": number,"project_url": string,"ready": number,"sent": number,"starts_on": string,"state": string,"template": string,"waiting": number
            }[]
                           },
"certificate_letter":
{ Args: { "p_bulk_daily": number,"p_id": number,"p_version": number }; Returns: {
              "email": string,"event_date": string,"event_title": string,"file_path": string,"is_full": boolean,"is_off": boolean,"message": string,"person_name": string,"public_id": string,"subject": string,"template": string
            }[]
                           },
"certificate_made":
{ Args: { "p_approval": string,"p_certificate": number,"p_file_path": string }; Returns: boolean
                           },
"certificate_mail_day":
{ Args: Record<PropertyKey, never>; Returns: {
              "ahead": number,"bulk": number,"used": number
            }[]
                           },
"certificate_news":
{ Args: { "p_news": string,"p_provider_id": string }; Returns: boolean
                           },
"certificate_next":
{ Args: { "p_approval": string }; Returns: {
              "certificate_id": number,"event_date": string,"event_title": string,"file_path": string,"length": string,"person_name": string,"public_id": string,"sentence": string,"signature_paths": (string)[],"signer_names": (string)[],"signer_titles": (string)[],"starts_on": string,"template": string
            }[]
                           },
"certificate_people":
{ Args: { "p_batch": number }; Returns: {
              "came": boolean,"email": string,"id": number,"next_at": string,"person_name": string,"public_id": string,"status": string,"status_at": string,"version": number
            }[]
                           },
"certificate_remove":
{ Args: { "p_id": number }; Returns: boolean
                           },
"certificate_send_again":
{ Args: { "p_email": string,"p_id": number,"p_version": number }; Returns: undefined
                           },
"certificate_sent":
{ Args: { "p_id": number,"p_ok": boolean,"p_version": number }; Returns: undefined
                           },
"certificate_signers":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": number,"signer_name": string,"signer_title": string
            }[]
                           },
"certificate_years":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount": number,"kind": string,"year": number
            }[]
                           },
"certificates_add":
{ Args: { "p_batch": number,"p_people": Json,"p_request": string }; Returns: number
                           },
"certificates_add_attendees":
{ Args: { "p_all"?: boolean,"p_batch": number }; Returns: number
                           },
"certificates_download":
{ Args: { "p_actor": string,"p_batch": number }; Returns: Json
                           },
"certificates_find":
{ Args: { "p_limit"?: number,"p_words": string }; Returns: {
              "batch_id": number,"email": string,"event_date": string,"event_title": string,"id": number,"label": string,"person_name": string,"public_id": string,"status": string
            }[]
                           },
"certificates_send":
{ Args: { "p_batch": number }; Returns: number
                           },
"certificates_stop":
{ Args: { "p_batch": number }; Returns: number
                           },
"certificates_test_accept":
{ Args: { "p_batch": number,"p_version": number }; Returns: boolean
                           },
"certificates_tested":
{ Args: { "p_actor": string,"p_batch": number,"p_version": number }; Returns: boolean
                           },
"challenge_flag_set":
{ Args: { "p_challenge": number,"p_flag_hash": string }; Returns: undefined
                           },
"challenges_with_flag":
{ Args: { "p_event": number }; Returns: number[]
                           },
"check_in":
{ Args: { "p_public_id": string,"p_scan_id": string,"p_scanned_at": string }; Returns: string
                           },
"check_in_undo":
{ Args: { "p_public_id": string,"p_scan_id": string }; Returns: string
                           },
"check_ins_send":
{ Args: { "p_event": number,"p_scans": Json }; Returns: (string)[]
                           },
"community_writers":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"contact_change":
{ Args: { "p_class": string,"p_college": string,"p_id": number,"p_interests": (string)[],"p_name": string,"p_phone": string,"p_version": number }; Returns: undefined
                           },
"contact_come_back":
{ Args: { "p_id": number,"p_person": string }; Returns: string | null
                           },
"contact_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "can_get": number,"filter": string,"people": number
            }[]
                           },
"contact_delete":
{ Args: { "p_id": number,"p_keep_out": boolean }; Returns: undefined
                           },
"contact_get":
{ Args: { "p_id": number }; Returns: {
              "added_by": string,"agreed_at": string,"class": string,"college": string,"email": string,"id": number,"interests": (string)[],"is_blocked": boolean,"last_contact_at": string,"name": string,"phone": string,"source": string,"source_note": string,"ticked_at": string,"ticked_note": string,"version": number
            }[]
                           },
"contact_invite":
{ Args: { "p_event": number,"p_filter": string,"p_people": number,"p_request_id": string,"p_subject": string,"p_words": string }; Returns: number
                           },
"contact_leave":
{ Args: { "p_person": string }; Returns: undefined
                           },
"contact_letter":
{ Args: { "p_letter": number }; Returns: Json
                           },
"contact_letter_sent":
{ Args: { "p_contacts": (number)[],"p_letter": number }; Returns: undefined
                           },
"contact_letters":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"event": string,"id": number,"people": number,"sent": number,"subject": string
            }[]
                           },
"contact_list":
{ Args: { "p_filter"?: string,"p_limit"?: number,"p_search"?: string,"p_skip"?: number }; Returns: {
              "class": string,"college": string,"email": string,"id": number,"interests": (string)[],"name": string,"total": number
            }[]
                           },
"contact_return":
{ Args: { "p_id": number }; Returns: { "email": string,"name": string,"person": string }[]
                           },
"contact_tick":
{ Args: { "p_contact": Json,"p_note": string,"p_source": string }; Returns: undefined
                           },
"contacts_add":
{ Args: { "p_actor": string,"p_note"?: string,"p_people": Json,"p_source": string }; Returns: {
              "added": number,"filled": number,"gone": number,"same": number
            }[]
                           },
"contacts_download":
{ Args: { "p_actor": string }; Returns: Json
                           },
"contacts_invited":
{ Args: { "p_events": (number)[] }; Returns: { "event": number,"filter": string,"people": number }[]
                           },
"contacts_known":
{ Args: { "p_actor": string,"p_people": (string)[] }; Returns: {
              "has_left": boolean,"person": string
            }[]
                           },
"ctf_board":
{ Args: { "p_event": number }; Returns: Json
                           },
"current_festival":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"dristi_state_set":
{ Args: { "p": Json,"p_festival": number | null,"p_next_version": number,"p_state": string,"p_version": number | null }; Returns: (number)[]
                           },
"dristi_opens":
{ Args: { "p_event": number }; Returns: string
                           },
"email_begin":
{ Args: { "p_address": string,"p_bulk": boolean,"p_bulk_daily": number,"p_content_hash": string,"p_daily": number,"p_key": string,"p_kind": string,"p_monthly"?: number,"p_way"?: string }; Returns: string
                           },
"email_bounced":
{ Args: { "p_provider_id": string,"p_reason": string }; Returns: undefined
                           },
"email_by_hand":
{ Args: { "p_address": string,"p_key": string,"p_kind": string }; Returns: boolean
                           },
"email_outcomes":
{ Args: { "p_keys": (string)[] }; Returns: {
              "message_key": string,"outcome": string,"outcome_at": string,"unsure": boolean,"way": string
            }[]
                           },
"email_settle":
{ Args: { "p_key": string,"p_provider_id"?: string,"p_state": string }; Returns: undefined
                           },
"email_states":
{ Args: { "p_keys": (string)[] }; Returns: {
              "key": string,"state": string
            }[]
                           },
"email_webhook":
{ Args: { "p_address"?: string,"p_at": string,"p_broadcast"?: string,"p_delivery_id": string,"p_email": string,"p_news": string }; Returns: boolean
                           },
"email_webhook_again":
{ Args: { "p_delivery_id": string }; Returns: boolean
                           },
"event_cancel":
{ Args: { "p_event": number,"p_reason": string }; Returns: number
                           },
"event_emails":
{ Args: { "p_event": number }; Returns: {
              "changed_at": string,"kind": string,"letter": number,"registration_id": number,"state": string
            }[]
                           },
"event_save":
{ Args: { "p_event": Json,"p_id"?: number,"p_schedule"?: Json,"p_version"?: number }; Returns: {
              "saved_id": number,"saved_version": number
            }[]
                           },
"event_sheet_set":
{ Args: { "p_event": number,"p_sheet": string }; Returns: undefined
                           },
"event_tell_change":
{ Args: { "p_event": number }; Returns: number
                           },
"event_write":
{ Args: { "p_audience": string,"p_body": string,"p_event": number,"p_request_id": string,"p_subject": string }; Returns: number
                           },
"feedback_about":
{ Args: { "p_public_id": string }; Returns: {
              "event_id": number,"title": string,"starts_at": string,"state": string,"liked": string | null,"better": string | null
            }[]
                           },
"feedback_ask":
{ Args: { "p_event": number }; Returns: number
                           },
"feedback_questions":
{ Args: { "p_event": number,"p_liked": string,"p_better": string }; Returns: undefined
                           },
"feedback_results":
{ Args: { "p_event": number }; Returns: Json
                           },
"feedback_save":
{ Args: { "p_better": string,"p_event": number,"p_liked": string,"p_mood": number,"p_ticket": string }; Returns: string
                           },
"flag_submit":
{ Args: { "p_challenge": number,"p_code_hash": string,"p_flag_hash": string }; Returns: string
                           },
"game_plan":
{ Args: { "p_event": number,"p_game": string,"p_matches": Json }; Returns: string
                           },
"game_unplan":
{ Args: { "p_event": number,"p_game": string }; Returns: string
                           },
"games_board":
{ Args: { "p_event": number }; Returns: Json
                           },
"github_push":
{ Args: { "p_commits": Json,"p_delivery_id": string,"p_full_name": string,"p_github_id": number }; Returns: string
                           },
"gmail_rest":
{ Args: { "p_about": string,"p_id": number }; Returns: {
              "room": number,"waiting": number
            }[]
                           },
"gmail_send_rest":
{ Args: { "p_about": string,"p_id": number }; Returns: number
                           },
"group_audience":
{ Args: { "p_job": Json }; Returns: Json
                           },
"group_begin":
{ Args: { "p_contacts"?: number,"p_key": string,"p_kind": string,"p_people": Json }; Returns: Json
                           },
"group_contact_gone":
{ Args: { "p_address": string }; Returns: undefined
                           },
"group_contacts_old":
{ Args: { "p_limit"?: number }; Returns: string[]
                           },
"group_end":
{ Args: { "p_key": string }; Returns: undefined
                           },
"group_get":
{ Args: { "p_id": number }; Returns: Json
                           },
"group_leave":
{ Args: { "p_addresses": (string)[],"p_id": number }; Returns: undefined
                           },
"group_people":
{ Args: { "p_id": number }; Returns: string[]
                           },
"group_save":
{ Args: { "p_broadcast"?: string,"p_hash"?: string,"p_id": number,"p_import"?: string,"p_segment"?: string,"p_step"?: string }; Returns: undefined
                           },
"group_stop":
{ Args: { "p_address": string,"p_at"?: string,"p_stopped": boolean }; Returns: undefined
                           },
"group_stopped":
{ Args: { "p_addresses": (string)[] }; Returns: (string)[]
                           },
"hackathon_board":
{ Args: { "p_event": number }; Returns: Json
                           },
"health":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"jobs_claim":
{ Args: { "p_limit"?: number,"p_seconds"?: number }; Returns: {
              "attempts": number,"id": number,"kind": string,"lock_token": string,"payload": Json,"way": string
            }[]
                           },
"jobs_finish":
{ Args: { "p_error"?: string,"p_id": number,"p_result": string,"p_token": string }; Returns: boolean
                           },
"jobs_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "amount": number,"kind": string,"oldest": string,"state": string
            }[]
                           },
"jobs_recover":
{ Args: Record<PropertyKey, never>; Returns: {
              "kind": string,"state": string
            }[]
                           },
"join_decide":
{ Args: { "p_accept": boolean,"p_id": number,"p_reply": string }; Returns: boolean
                           },
"join_cv_begin":
{ Args: never; Returns: string
                           },
"join_request":
{ Args: { "p_email": string,"p_interests": (string)[],"p_message": string,"p_name": string,"p_semester"?: number,"p_cv"?: string,"p_phone"?: string }; Returns: string
                           },
"join_tell":
{ Args: { "p_turn_id": string }; Returns: {
              "email": string,"public_id": string
            }[]
                           },
"join_wait":
{ Args: { "p_email": string,"p_public_id": string }; Returns: string
                           },
"join_wait_leave":
{ Args: { "p_public_id": string }; Returns: undefined
                           },
"joining_set":
{ Args: { "p_open": boolean,"p_opens_at"?: string }; Returns: undefined
                           },
"list_months":
{ Args: { "p_list": string,"p_owner"?: string,"p_trash"?: boolean }; Returns: {
            "month": string
          }[]
                           },
"live_board":
{ Args: { "p_arena": string }; Returns: Json
                           },
"log_out":
{ Args: { "p_everywhere": boolean }; Returns: undefined
                           },
"match_change":
{ Args: { "p_match": number,"p_starts"?: string,"p_teams"?: Json,"p_version": number }; Returns: string
                           },
"match_save":
{ Args: { "p_clear_later"?: boolean,"p_match": number,"p_score1": number,"p_score2": number,"p_state": string,"p_version": number }; Returns: string
                           },
"media_at_cloudinary":
{ Args: { "p_id": number }; Returns: boolean
                           },
"media_ready":
{ Args: { "p_bytes": number,"p_height": number,"p_id": number,"p_width": number }; Returns: undefined
                           },
"media_remove":
{ Args: { "p_id": number }; Returns: undefined
                           },
"media_uses":
{ Args: { "p_id": number }; Returns: {
              "is_public": boolean,"kind": string,"title": string
            }[]
                           },
"message_reply":
{ Args: { "p_id": number,"p_reply": string }; Returns: boolean
                           },
"message_send":
{ Args: { "p_about": string,"p_body": string,"p_email": string,"p_name": string,"p_request_id": string }; Returns: undefined
                           },
"messages_find":
{ Args: { "p_limit"?: number,"p_words": string }; Returns: {
              "about": string,"assigned_to": string,"body": string,"created_at": string,"id": number,"name": string,"state": string,"total": number
            }[]
                           },
"people_download":
{ Args: { "p_actor": string,"p_event": number }; Returns: Json
                           },
"person_save":
{ Args: { "p_id": number | null,"p_person": Json,"p_places": Json,"p_request"?: string,"p_version": number | null }; Returns: {
              "id": number,"version": number
            }[]
                           },
"person_photo_begin":
{ Args: { p_person: number }; Returns: string
                           },
"person_photo_set":
{ Args: { p_file: string; p_has_cut: boolean; p_person: number }; Returns: undefined
                           },
"person_take_down":
{ Args: { "p_everything": boolean,"p_id": number }; Returns: undefined
                           },
"photo_take_down":
{ Args: { "p_photo": number }; Returns: string[]
                           },
"photos_add":
{ Args: { "p_album": number,"p_media": (number)[] }; Returns: number
                           },
"home_photos_set":
{ Args: { "p_media": (number)[] }; Returns: undefined
                           },
"photos_order":
{ Args: { "p_album": number,"p_photos": (number)[] }; Returns: undefined
                           },
"post_ask_for_changes":
{ Args: { "p_id": number,"p_version": number,"p_words": string }; Returns: undefined
                           },
"post_note_done":
{ Args: { "p_how": string,"p_note": number }; Returns: undefined
                           },
"rate_limit_ok":
{ Args: { "p_key": string,"p_limit": number,"p_seconds": number }; Returns: boolean
                           },
"registration_add":
{ Args: { "p_email": string,"p_event": number,"p_name": string,"p_request_id": string }; Returns: string
                           },
"registration_cancel":
{ Args: { "p_link_version": number,"p_public_id": string }; Returns: string
                           },
"registration_look":
{ Args: { "p_public_id": string }; Returns: Json
                           },
"registration_remind":
{ Args: { "p_link_version": number,"p_public_id": string,"p_reminders": (string)[] }; Returns: string
                           },
"registrations_cancel_many":
{ Args: { "p_ids": (number)[] }; Returns: number
                           },
"own_board":
{ Args: { "p_event_slug": string }; Returns: Json
                           },
"repositories_to_look":
{ Args: { "p_most": number }; Returns: {
              "etag": string,"is_known": boolean,"name": string,"repository": number,"since": string,"until": string
            }[]
                           },
"repository_connect":
{ Args: { "p_full_name": string,"p_team": number }; Returns: undefined
                           },
"repository_looked":
{ Args: { "p_commits": Json,"p_etag": string,"p_github_id": number | null,"p_name": string,"p_repository": number }; Returns: number
                           },
"requests_find":
{ Args: { "p_limit"?: number,"p_words": string }; Returns: {
              "created_at": string,"cv": string | null,"decided_at": string,"email": string,"id": number,"interests": (string)[],"message": string,"name": string,"phone": string | null,"reply": string,"semester": number,"state": string,"total": number
            }[]
                           },
"score_add":
{ Args: { "p_again"?: boolean,"p_points": number,"p_reason": string,"p_request_id": string,"p_team": number }; Returns: string
                           },
"score_undo":
{ Args: { "p_entry": number,"p_request_id": string }; Returns: boolean
                           },
"signature_add":
{ Args: { "p_actor": string,"p_agreed_on": string,"p_file_path": string,"p_name": string,"p_title": string }; Returns: number
                           },
"signature_remove":
{ Args: { "p_actor": string,"p_id": number }; Returns: string
                           },
"signature_replace":
{ Args: { "p_actor": string,"p_agreed_on": string,"p_file_path": string,"p_id": number }; Returns: string
                           },
"signature_uses":
{ Args: { "p_batch"?: number }; Returns: {
              "amount": number,"approved_at": string,"approved_by": string,"batch_id": number,"event_title": string,"expires_at": string,"label": string,"signers": (string)[]
            }[]
                           },
"signatures_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "agreed_on": string,"id": number,"last_used": string,"signer_name": string,"signer_title": string
            }[]
                           },
"site_search":
{ Args: { "p_text": string }; Returns: {
              "kind": string,"place": string,"slug": string,"starts_at": string,"summary": string,"title": string
            }[]
                           },
"inbox_people":
{ Args: Record<PropertyKey, never>; Returns: {
                              "can_answer": boolean,"name": string,"user_id": string
                            }[]
                           },
"staff_check_invite":
{ Args: { "p_actor": string,"p_email": string }; Returns: undefined
                           },
"staff_list":
{ Args: { "p_group"?: string,"p_limit"?: number,"p_search"?: string,"p_skip"?: number,"p_user"?: string }; Returns: {
              "asked_for": string,"confirmed": boolean,"created_at": string,"email": string,"last_login": string,"name": string,"rights": (string)[],"role": string,"second_step": boolean,"status": string,"total": number,"user_id": string,"writer_from": string
            }[]
                           },
"staff_reset_second_step":
{ Args: { "p_actor": string,"p_user": string }; Returns: undefined
                           },
"staff_set_role":
{ Args: { "p_actor": string,"p_known_rights"?: (string)[],"p_known_role"?: string,"p_name"?: string,"p_rights"?: (string)[],"p_role": string,"p_status": string,"p_user": string,"p_writer_from"?: string }; Returns: undefined
                           },
"take_seat":
{ Args: { "p_answers"?: Json,"p_email": string,"p_event_slug": string,"p_name": string,"p_reminders"?: (string)[],"p_request_id": string }; Returns: Json
                           },
"team_add":
{ Args: { "p_code_hash": string,"p_event": number,"p_members": Json,"p_name": string }; Returns: string
                           },
"team_by_code":
{ Args: { "p_code_hash": string }; Returns: {
              "arena": string,"event_id": number,"name": string,"team_id": number
            }[]
                           },
"team_code_set":
{ Args: { "p_code_hash": string,"p_team": number }; Returns: undefined
                           },
"team_repository":
{ Args: { "p_code_hash": string,"p_full_name": string }; Returns: string
                           },
"team_register":
{ Args: { "p_code_hash": string,"p_event_slug": string,"p_members": Json,"p_name": string }; Returns: string
                           },
"team_tries_back":
{ Args: { "p_keys": (string)[],"p_seconds": number }; Returns: undefined
                           },
"tell_alone":
{ Args: { "p_job": Json,"p_registrations": (number)[] }; Returns: undefined
                           },
"waiting_find":
{ Args: { "p_limit"?: number,"p_words": string }; Returns: {
              "created_at": string,"email": string,"place": number,"told_at": string,"total": number
            }[]
                           },
"waiting_list_taken":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"webhook_get":
{ Args: { "p_delivery_id": string,"p_source": string }; Returns: Json
                           },
"webhook_save":
{ Args: { "p_delivery_id": string,"p_payload": Json,"p_source": string }; Returns: boolean
                           },
"year_add":
{ Args: { "p_from"?: number,"p_slug": string }; Returns: number
                           },
"year_order":
{ Args: { "p_members": (number)[],"p_version": number,"p_year": number }; Returns: number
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
