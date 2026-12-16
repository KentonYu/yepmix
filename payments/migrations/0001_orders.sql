-- Payment state only. No file data, hashes, customer profiles or webhook bodies.
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  batch TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('creating','pending','paid','revoked','expired')),
  created INTEGER NOT NULL,
  lease INTEGER NOT NULL DEFAULT 0,
  checked INTEGER NOT NULL DEFAULT 0,
  checkout TEXT UNIQUE,
  url TEXT,
  receipt TEXT UNIQUE,
  expires INTEGER
);
CREATE UNIQUE INDEX active_batch ON orders(owner,batch)
  WHERE state IN ('creating','pending','paid');
CREATE INDEX order_history ON orders(owner,batch,created DESC);
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  receipt TEXT NOT NULL,
  received INTEGER NOT NULL
);
CREATE INDEX receipt_events ON events(receipt,kind);
