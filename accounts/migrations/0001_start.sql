-- Linkwijzer accounts. De server bewaart geen namen, e-mailadressen of leesbare links.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,               -- willekeurig nummer
  beheer INTEGER NOT NULL DEFAULT 0, -- 1 = mag uitnodigen
  gemaakt INTEGER NOT NULL,
  herstel_hash TEXT NOT NULL UNIQUE  -- sha-256 van het inlogdeel van de herstelcode
);
CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  publiek TEXT NOT NULL,             -- publieke sleutel (base64url)
  teller INTEGER NOT NULL DEFAULT 0,
  gemaakt INTEGER NOT NULL,
  gebruikt INTEGER NOT NULL
);
CREATE INDEX passkeys_account ON passkeys(account);
-- De geheime sleutel van een account, steeds versleuteld met iets wat alleen de gebruiker heeft
CREATE TABLE sleutels (
  account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  soort TEXT NOT NULL CHECK (soort IN ('passkey','zin','herstel')),
  ref TEXT NOT NULL DEFAULT '',      -- id van de passkey, anders leeg
  zout TEXT NOT NULL,
  iv TEXT NOT NULL,
  ct TEXT NOT NULL,
  PRIMARY KEY (account, soort, ref)
);
-- De tegels, versleuteld op het apparaat
CREATE TABLE kluizen (
  account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  versie INTEGER NOT NULL,
  iv TEXT NOT NULL,
  ct TEXT NOT NULL,
  gewijzigd INTEGER NOT NULL
);
CREATE TABLE sessies (
  hash TEXT PRIMARY KEY,             -- sha-256 van het sessienummer in de cookie
  account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  vers INTEGER NOT NULL,             -- wanneer voor het laatst echt ingelogd
  verloopt INTEGER NOT NULL
);
CREATE INDEX sessies_account ON sessies(account);
CREATE TABLE uitnodigingen (
  hash TEXT PRIMARY KEY,
  gemaakt INTEGER NOT NULL,
  verloopt INTEGER NOT NULL,
  gebruikt INTEGER
);
CREATE TABLE gebruikte_vragen (id TEXT PRIMARY KEY, verloopt INTEGER NOT NULL);
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
