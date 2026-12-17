-- Row-level security: a second guard on tenant isolation, behind the libraryId filter every query has.
--
-- The API sets app.library_id to the signed-in user's library before its queries (see
-- src/database/tenant-pool.ts). With it set, rows of other libraries are invisible and cannot be
-- written. Unset (login, signup, background jobs, the platform admin) means no filter.
--
-- The API runs its queries as libms_app (SET ROLE), a role without BYPASSRLS, because the login
-- that owns the tables (and a local superuser) would otherwise skip the policies.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'libms_app') THEN
    CREATE ROLE libms_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

-- The login running the migrations (the same one the API uses) may switch to the role.
GRANT libms_app TO CURRENT_USER;

GRANT USAGE ON SCHEMA public TO libms_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO libms_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO libms_app;
-- Tables and sequences of later migrations too.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO libms_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO libms_app;

-- True when no library is set, otherwise only for that library's rows. A plain SQL function, so the
-- planner inlines it and the library_id indexes are still used.
CREATE FUNCTION libms_library_visible(row_library uuid) RETURNS boolean
LANGUAGE sql STABLE PARALLEL SAFE
AS $$
  SELECT CASE
    WHEN coalesce(current_setting('app.library_id', true), '') = '' THEN true
    ELSE row_library = current_setting('app.library_id', true)::uuid
  END
$$;

ALTER TABLE "libraries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "libraries" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "libraries"
  USING (libms_library_visible(id)) WITH CHECK (libms_library_visible(id));

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "users"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "branches"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "user_branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_branches" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "user_branches"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "floors" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "floors" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "floors"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "seats" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "seats" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "seats"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "shifts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shifts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "shifts"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "plans" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "plans"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "holidays" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "holidays" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "holidays"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "students" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "students" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "students"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "bookings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "bookings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "bookings"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invoices"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "payments"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "activity_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activity_logs" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "activity_logs"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "messaging_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messaging_settings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "messaging_settings"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "messages"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

ALTER TABLE "attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "attendance"
  USING (libms_library_visible(library_id)) WITH CHECK (libms_library_visible(library_id));

-- Invoice lines have no library_id: visible when their invoice is (that lookup is itself filtered).
ALTER TABLE "invoice_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoice_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "invoice_lines"
  USING (EXISTS (SELECT 1 FROM "invoices" i WHERE i.id = invoice_id))
  WITH CHECK (EXISTS (SELECT 1 FROM "invoices" i WHERE i.id = invoice_id));
