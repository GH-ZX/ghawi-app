-- One Worker, many invitations.
--
-- invites:      one row per invitation. Its id is its address: a subdomain
--               when src/lib/invite-domains.ts lists it, invite.ghawi.app/p/<id>
--               otherwise. 'owner' is the account that edits it, NULL while
--               only the site's admin does.
-- invite_accounts: the people who edit their own invitation, signing in at
--               invite.ghawi.app/dashboard. Passwords are set by the admin and
--               kept as PBKDF2 hashes; NULL means nobody can sign in yet. 'rev'
--               goes up with a new password or a pause and signs them out.
-- invite_data:  what invite_settings held, per invitation: 'config' (JSON),
--               'logo' and 'share' (data: URLs), 'song' (JSON, file in R2).
--               An invitation with no 'config' shows the neutral sample.
--
-- Guests, replies and photos gain the invitation they belong to. Guest links
-- stay unique across all invitations, so a link sent for one address still
-- finds its invitation if that moves to another.
--
-- invite_settings is left as it was, unused from here on.

CREATE TABLE IF NOT EXISTS invite_accounts (
  username       TEXT PRIMARY KEY,
  name           TEXT    NOT NULL,
  password_hash  TEXT,
  rev            INTEGER NOT NULL DEFAULT 0,
  active         INTEGER NOT NULL DEFAULT 1,
  last_seen      TEXT,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS invites (
  id          TEXT PRIMARY KEY,
  label       TEXT    NOT NULL,
  owner       TEXT    REFERENCES invite_accounts(username) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS invite_data (
  invite      TEXT NOT NULL REFERENCES invites(id) ON DELETE CASCADE,
  key         TEXT NOT NULL,
  value       TEXT NOT NULL,
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (invite, key)
);

ALTER TABLE invite_guests ADD COLUMN invite TEXT NOT NULL DEFAULT 'invite';
ALTER TABLE invite_rsvps ADD COLUMN invite TEXT NOT NULL DEFAULT 'invite';
ALTER TABLE invite_photos ADD COLUMN invite TEXT NOT NULL DEFAULT 'invite';

CREATE INDEX IF NOT EXISTS idx_invites_owner ON invites (owner);
CREATE INDEX IF NOT EXISTS idx_invite_guests_invite ON invite_guests (invite, id DESC);
CREATE INDEX IF NOT EXISTS idx_invite_rsvps_invite ON invite_rsvps (invite, id DESC);
CREATE INDEX IF NOT EXISTS idx_invite_photos_invite ON invite_photos (invite, sort, created_at);

-- The general invitation at invite.ghawi.app.
INSERT OR IGNORE INTO invites (id, label) VALUES ('invite', 'الدعوة العامة');
