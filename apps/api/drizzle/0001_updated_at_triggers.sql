-- updated_at is set by the database, not by whoever writes the row: a script, a raw UPDATE and the
-- application all get the same answer, and a later sync can trust the column.
--
-- Every table with an updated_at column gets this trigger, named <table>_set_updated_at, in the
-- migration that creates the table. A test fails when one is missing. The four tables Better Auth
-- owns are left to Better Auth.
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER user_profiles_set_updated_at BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
--> statement-breakpoint
CREATE TRIGGER invites_set_updated_at BEFORE UPDATE ON invites FOR EACH ROW EXECUTE FUNCTION set_updated_at();
