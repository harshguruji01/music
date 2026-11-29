-- ============================================================
-- GURU MUSIC — Migration 0003: Advanced Cloud Library,
-- Creator Notifications, and Copyright/Content Reports
-- ============================================================

-- 1. Personal Cloud Playlists (user-owned)
CREATE TABLE IF NOT EXISTS public.user_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  description text,
  cover_url text,
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_playlists_user ON public.user_playlists(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.user_playlist_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  playlist_id uuid NOT NULL REFERENCES public.user_playlists(id) ON DELETE CASCADE,
  track_id uuid NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  added_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(playlist_id, track_id)
);

ALTER TABLE public.user_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_playlist_tracks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own playlists" ON public.user_playlists;
CREATE POLICY "Users manage own playlists"
  ON public.user_playlists FOR ALL
  USING (auth.uid() = user_id OR is_public = true)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own playlist tracks" ON public.user_playlist_tracks;
CREATE POLICY "Users manage own playlist tracks"
  ON public.user_playlist_tracks FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_playlists p
      WHERE p.id = playlist_id AND (p.user_id = auth.uid() OR p.is_public = true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_playlists p
      WHERE p.id = playlist_id AND p.user_id = auth.uid()
    )
  );

-- 2. Creator Notifications (private to creator owner + admin)
CREATE TABLE IF NOT EXISTS public.creator_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_creator_notifications_user ON public.creator_notifications(user_id, created_at DESC);

ALTER TABLE public.creator_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators read own notifications" ON public.creator_notifications;
CREATE POLICY "Creators read own notifications"
  ON public.creator_notifications FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Creators mark own notifications read" ON public.creator_notifications;
CREATE POLICY "Creators mark own notifications read"
  ON public.creator_notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins manage creator notifications" ON public.creator_notifications;
CREATE POLICY "Admins manage creator notifications"
  ON public.creator_notifications FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
  );

-- 3. Copyright & Content Reports (public submit, admin-only review)
CREATE TABLE IF NOT EXISTS public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id uuid REFERENCES public.tracks(id) ON DELETE CASCADE,
  reporter_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED')),
  admin_notes text,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated or guest report insert" ON public.content_reports;
CREATE POLICY "Authenticated or guest report insert"
  ON public.content_reports FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Admins manage content reports" ON public.content_reports;
CREATE POLICY "Admins manage content reports"
  ON public.content_reports FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
  );
