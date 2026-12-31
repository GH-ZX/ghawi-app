-- One Worker, many invitations.
--
-- invites:      one row per invitation. Its id is its address: a subdomain
--               when src/lib/invite-domains.ts lists it, invite.ghawi.app/p/<id>
--               otherwise. 'owner_hash' is the hash of the code its owner edits
--               it with (<address>/edit), NULL while there is none; 'owner_rev'
--               goes up with every change of code and signs the old one out.
-- invite_data:  what invite_settings held, per invitation: 'config' (JSON),
--               'logo' and 'share' (data: URLs), 'song' (JSON, file in R2).
--               An invitation with no 'config' shows the neutral sample.
--
-- Guests, replies and photos gain the invitation they belong to. Guest links
-- stay unique across all invitations, so a link sent for one address still
-- finds its invitation if that moves to another.
--
-- invite_settings is left as it was, unused from here on.

CREATE TABLE IF NOT EXISTS invites (
  id          TEXT PRIMARY KEY,
  label       TEXT    NOT NULL,
  owner_hash  TEXT,
  owner_rev   INTEGER NOT NULL DEFAULT 0,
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

CREATE INDEX IF NOT EXISTS idx_invite_guests_invite ON invite_guests (invite, id DESC);
CREATE INDEX IF NOT EXISTS idx_invite_rsvps_invite ON invite_rsvps (invite, id DESC);
CREATE INDEX IF NOT EXISTS idx_invite_photos_invite ON invite_photos (invite, sort, created_at);

-- The general invitation at invite.ghawi.app.
INSERT OR IGNORE INTO invites (id, label) VALUES ('invite', 'الدعوة العامة');
